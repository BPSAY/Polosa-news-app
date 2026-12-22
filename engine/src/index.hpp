#pragma once
// In-memory search & ranking index. No database: the Go service is the source
// of truth and pushes documents here. Thread safety is provided by the caller
// (a std::shared_mutex in the HTTP layer).
#include <string>
#include <vector>
#include <unordered_map>
#include <map>
#include <unordered_set>
#include <cmath>
#include <cstdint>
#include <ctime>
#include <algorithm>
#include <limits>
#include <functional>
#include <chrono>

#include "text.hpp"

namespace polosa {

struct Doc {
    long long id = 0;
    std::string topic;
    std::string title;
    std::string summary;
    std::string source;
    long long published = 0;   // unix seconds
    int likes = 0;
    int bookmarks = 0;
    int comments = 0;
};

struct Hit {
    long long id;
    double score;
};

struct Story {
    long long id;
    double heat;
    std::vector<std::string> sources;
};

// BM25 parameters.
static constexpr double BM25_K1 = 1.5;
static constexpr double BM25_B = 0.75;
static constexpr double STORY_COSINE = 0.30;
static constexpr long long STORY_WINDOW_S = 48 * 3600;

class Index {
public:
    // Replace-or-insert a batch of documents. Returns {indexed, total}.
    std::pair<int,int> add_documents(std::vector<Doc> docs) {
        for (auto& d : docs) {
            auto it = id_to_pos_.find(d.id);
            if (it != id_to_pos_.end()) {
                docs_[it->second] = std::move(d);
            } else {
                id_to_pos_[d.id] = docs_.size();
                docs_.push_back(std::move(d));
            }
        }
        rebuild();
        return {static_cast<int>(docs.size()), static_cast<int>(docs_.size())};
    }

    void clear() {
        docs_.clear();
        id_to_pos_.clear();
        postings_.clear();
        doc_len_.clear();
        tfidf_.clear();
        avgdl_ = 0;
        clusters_dirty_ = true;
        last_search_us_ = 0;
    }

    void patch(long long id, int likes, int bookmarks, int comments) {
        auto it = id_to_pos_.find(id);
        if (it == id_to_pos_.end()) return;
        docs_[it->second].likes = likes;
        docs_[it->second].bookmarks = bookmarks;
        docs_[it->second].comments = comments;
        // counters do not affect text/clusters, only heat.
    }

    size_t size() const { return docs_.size(); }
    long long last_search_us() const { return last_search_us_; }

    std::vector<Hit> search(const std::string& q, const std::string& topic, int limit) {
        auto t0 = std::chrono::steady_clock::now();
        std::vector<std::string> terms = tokenize(q);
        std::unordered_map<long long, double> scores;
        size_t N = docs_.size();
        if (N == 0) { last_search_us_ = 0; return {}; }
        for (const auto& term : terms) {
            auto pit = postings_.find(term);
            if (pit == postings_.end()) continue;
            const auto& plist = pit->second;
            double df = static_cast<double>(plist.size());
            double idf = std::log(1.0 + (static_cast<double>(N) - df + 0.5) / (df + 0.5));
            for (const auto& [docId, tf] : plist) {
                auto dit = id_to_pos_.find(docId);
                if (dit == id_to_pos_.end()) continue;
                const Doc& d = docs_[dit->second];
                if (!topic.empty() && d.topic != topic) continue;
                double dl = doc_len_[docId];
                double denom = tf + BM25_K1 * (1.0 - BM25_B + BM25_B * dl / (avgdl_ > 0 ? avgdl_ : 1.0));
                double s = idf * (tf * (BM25_K1 + 1.0)) / (denom > 0 ? denom : 1.0);
                scores[docId] += s;
            }
        }
        std::vector<Hit> hits;
        hits.reserve(scores.size());
        for (auto& [id, sc] : scores) hits.push_back({id, sc});
        std::sort(hits.begin(), hits.end(), [](const Hit& a, const Hit& b) {
            if (a.score != b.score) return a.score > b.score;
            return a.id < b.id;
        });
        if (limit > 0 && static_cast<int>(hits.size()) > limit) hits.resize(limit);
        auto t1 = std::chrono::steady_clock::now();
        last_search_us_ = std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count();
        return hits;
    }

    std::vector<Hit> similar(long long id, int limit) {
        auto it = id_to_pos_.find(id);
        if (it == id_to_pos_.end()) return {};
        const auto& base = tfidf_[it->second];
        std::vector<Hit> hits;
        for (size_t i = 0; i < docs_.size(); i++) {
            if (docs_[i].id == id) continue;
            double c = cosine(base, tfidf_[i]);
            if (c > 0.0) hits.push_back({docs_[i].id, c});
        }
        std::sort(hits.begin(), hits.end(), [](const Hit& a, const Hit& b) {
            if (a.score != b.score) return a.score > b.score;
            return a.id < b.id;
        });
        if (limit > 0 && static_cast<int>(hits.size()) > limit) hits.resize(limit);
        return hits;
    }

    std::vector<Story> trending(int limit) {
        ensure_clusters();
        // heat per doc, then pick best article per cluster.
        std::vector<double> heats = compute_heats();
        std::unordered_map<int, size_t> best; // cluster -> doc index of max heat
        for (size_t i = 0; i < docs_.size(); i++) {
            int c = cluster_of_[i];
            auto it = best.find(c);
            if (it == best.end() || heats[i] > heats[it->second] ||
                (heats[i] == heats[it->second] && docs_[i].published > docs_[it->second].published)) {
                best[c] = i;
            }
        }
        std::vector<Story> stories;
        for (auto& [c, idx] : best) {
            Story s;
            s.id = docs_[idx].id;
            s.heat = heats[idx];
            std::unordered_set<std::string> srcs;
            for (size_t i = 0; i < docs_.size(); i++) {
                if (cluster_of_[i] == c) srcs.insert(docs_[i].source);
            }
            s.sources.assign(srcs.begin(), srcs.end());
            std::sort(s.sources.begin(), s.sources.end());
            stories.push_back(std::move(s));
        }
        std::sort(stories.begin(), stories.end(), [](const Story& a, const Story& b) {
            if (a.heat != b.heat) return a.heat > b.heat;
            return a.id < b.id;
        });
        if (limit > 0 && static_cast<int>(stories.size()) > limit) stories.resize(limit);
        return stories;
    }

    // heat map for a list of ids.
    std::unordered_map<long long, double> heat_for(const std::vector<long long>& ids) {
        ensure_clusters();
        std::vector<double> heats = compute_heats();
        std::unordered_map<long long, double> out;
        for (long long id : ids) {
            auto it = id_to_pos_.find(id);
            if (it == id_to_pos_.end()) { out[id] = 0.0; continue; }
            out[id] = heats[it->second];
        }
        return out;
    }

private:
    std::vector<Doc> docs_;
    std::unordered_map<long long, size_t> id_to_pos_;
    std::unordered_map<std::string, std::vector<std::pair<long long, double>>> postings_; // term -> (id, tf)
    std::unordered_map<long long, double> doc_len_;
    std::vector<std::unordered_map<std::string, double>> tfidf_;
    double avgdl_ = 0;
    long long last_search_us_ = 0;

    // cluster bookkeeping
    bool clusters_dirty_ = true;
    std::vector<int> cluster_of_;
    std::vector<double> idf_cache_;
    std::vector<std::string> term_of_;

    static double now_seconds() { return static_cast<double>(std::time(nullptr)); }

    void rebuild() {
        postings_.clear();
        doc_len_.clear();
        tfidf_.assign(docs_.size(), {});
        // term frequencies (title words count twice)
        std::vector<std::unordered_map<std::string, double>> tfs(docs_.size());
        std::vector<double> dls(docs_.size(), 0);
        std::unordered_map<std::string, int> df;
        for (size_t i = 0; i < docs_.size(); i++) {
            auto title_terms = tokenize(docs_[i].title);
            auto body_terms = tokenize(docs_[i].summary + " " + docs_[i].source);
            auto& tf = tfs[i];
            for (auto& t : title_terms) tf[t] += 2.0;
            for (auto& t : body_terms) tf[t] += 1.0;
            double len = 0;
            for (auto& [term, cnt] : tf) { len += cnt; }
            dls[i] = len;
        }
        double total = 0;
        for (size_t i = 0; i < docs_.size(); i++) {
            total += dls[i];
            for (auto& [term, cnt] : tfs[i]) {
                postings_[term].push_back({docs_[i].id, cnt});
                df[term]++;
            }
        }
        avgdl_ = docs_.empty() ? 0 : total / static_cast<double>(docs_.size());
        // doc length and idf-based tf-idf vectors
        for (size_t i = 0; i < docs_.size(); i++) {
            doc_len_[docs_[i].id] = dls[i];
        }
        size_t N = docs_.size();
        for (size_t i = 0; i < docs_.size(); i++) {
            auto& vec = tfidf_[i];
            for (auto& [term, cnt] : tfs[i]) {
                double dfv = static_cast<double>(df[term]);
                double idf = std::log(1.0 + (static_cast<double>(N) - dfv + 0.5) / (dfv + 0.5));
                vec[term] = cnt * idf;
            }
        }
        clusters_dirty_ = true;
    }

    static double cosine(const std::unordered_map<std::string, double>& a,
                         const std::unordered_map<std::string, double>& b) {
        if (a.empty() || b.empty()) return 0.0;
        const std::unordered_map<std::string, double>* small = &a;
        const std::unordered_map<std::string, double>* big = &b;
        if (a.size() > b.size()) std::swap(small, big);
        double dot = 0.0;
        for (auto& [term, w] : *small) {
            auto it = big->find(term);
            if (it != big->end()) dot += w * it->second;
        }
        if (dot == 0.0) return 0.0;
        double na = 0.0, nb = 0.0;
        for (auto& [_, w] : a) na += w * w;
        for (auto& [_, w] : b) nb += w * w;
        if (na == 0.0 || nb == 0.0) return 0.0;
        return dot / (std::sqrt(na) * std::sqrt(nb));
    }

    // union-find over documents; connected components are stories.
    void ensure_clusters() {
        if (!clusters_dirty_) return;
        size_t n = docs_.size();
        std::vector<int> parent(n);
        for (size_t i = 0; i < n; i++) parent[i] = static_cast<int>(i);
        std::function<int(int)> find = [&](int x) {
            while (parent[x] != x) { parent[x] = parent[parent[x]]; x = parent[x]; }
            return x;
        };
        auto unite = [&](int a, int b) { parent[find(a)] = find(b); };
        for (size_t i = 0; i < n; i++) {
            for (size_t j = i + 1; j < n; j++) {
                if (docs_[i].source == docs_[j].source) continue;
                if (std::llabs(docs_[i].published - docs_[j].published) > STORY_WINDOW_S) continue;
                double c = cosine(tfidf_[i], tfidf_[j]);
                if (c >= STORY_COSINE) unite(static_cast<int>(i), static_cast<int>(j));
            }
        }
        // compact roots to cluster ids
        cluster_of_.assign(n, 0);
        std::unordered_map<int,int> remap;
        int next = 0;
        for (size_t i = 0; i < n; i++) {
            int r = find(static_cast<int>(i));
            auto it = remap.find(r);
            if (it == remap.end()) { remap[r] = next; cluster_of_[i] = next; next++; }
            else cluster_of_[i] = it->second;
        }
        clusters_dirty_ = false;
    }

    std::vector<double> compute_heats() {
        size_t n = docs_.size();
        std::vector<double> heats(n, 0.0);
        // number of distinct other sources per cluster
        std::unordered_map<int, std::unordered_set<std::string>> cluster_sources;
        for (size_t i = 0; i < n; i++) cluster_sources[cluster_of_[i]].insert(docs_[i].source);
        double now = now_seconds();
        for (size_t i = 0; i < n; i++) {
            const Doc& d = docs_[i];
            // distinct sources on same story minus this article's own source
            int others = 0;
            const auto& srcs = cluster_sources[cluster_of_[i]];
            others = static_cast<int>(srcs.size());
            if (srcs.count(d.source)) others -= 1; // exclude own source
            if (others < 0) others = 0;
            double age_hours = (now - static_cast<double>(d.published)) / 3600.0;
            if (age_hours < 0) age_hours = 0;
            double base = 3.0 * others + d.likes + d.bookmarks + 2.0 * d.comments;
            double decay = std::pow(0.5, age_hours / 24.0);
            heats[i] = base * decay;
        }
        return heats;
    }
};

} // namespace polosa
