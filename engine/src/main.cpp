#include <string>
#include <vector>
#include <shared_mutex>
#include <mutex>
#include <chrono>
#include <cstdio>
#include <iostream>
#include <ctime>

#include "httplib.h"
#include "json.hpp"
#include "index.hpp"

using json = nlohmann::json;
using namespace polosa;

static Index g_index;
static std::shared_mutex g_mu;
static const std::chrono::steady_clock::time_point g_start = std::chrono::steady_clock::now();

static void send_json(httplib::Response& res, int status, const json& body) {
    res.status = status;
    res.set_content(body.dump(), "application/json; charset=utf-8");
}

static void send_error(httplib::Response& res, int status, const std::string& code, const std::string& message) {
    json body;
    body["error"] = { {"code", code}, {"message", message} };
    send_json(res, status, body);
}

static Doc doc_from_json(const json& j) {
    Doc d;
    d.id = j.value("id", 0LL);
    d.topic = j.value("topic", std::string());
    d.title = j.value("title", std::string());
    d.summary = j.value("summary", std::string());
    d.source = j.value("source", std::string());
    d.likes = j.value("likes", 0);
    d.bookmarks = j.value("bookmarks", 0);
    d.comments = j.value("comments", 0);
    // published_at is an RFC3339 string like 2026-12-22T08:10:01Z
    std::string pub = j.value("published_at", std::string());
    struct tm tm{};
    if (!pub.empty()) {
        int y=0,mo=1,da=1,h=0,mi=0,s=0;
        if (std::sscanf(pub.c_str(), "%d-%d-%dT%d:%d:%d", &y,&mo,&da,&h,&mi,&s) == 6) {
            tm.tm_year = y - 1900; tm.tm_mon = mo - 1; tm.tm_mday = da;
            tm.tm_hour = h; tm.tm_min = mi; tm.tm_sec = s;
            d.published = static_cast<long long>(timegm(&tm));
        }
    }
    return d;
}

int main() {
    int port = 8090;
    if (const char* p = std::getenv("PORT")) port = std::atoi(p);
    const char* host = "0.0.0.0";
    if (const char* h = std::getenv("HOST")) host = h;

    httplib::Server svr;

    // Log one line per request: method, path, status, duration.
    svr.set_logger([](const httplib::Request& req, const httplib::Response& res) {
        double ms = 0;
        (void)ms;
        std::fprintf(stdout, "engine %s %s %d\n", req.method.c_str(), req.path.c_str(), res.status);
        std::fflush(stdout);
    });

    svr.set_error_handler([](const httplib::Request& req, httplib::Response& res) {
        if (res.status == 404) {
            send_error(res, 404, "not_found", "Не найдено");
        } else if (res.body.empty()) {
            send_error(res, res.status, "error", "Ошибка движка");
        }
    });

    svr.Put("/v1/documents", [](const httplib::Request& req, httplib::Response& res) {
        json body;
        try { body = json::parse(req.body); }
        catch (...) { send_error(res, 400, "bad_request", "Некорректный JSON"); return; }
        if (!body.contains("documents") || !body["documents"].is_array()) {
            send_error(res, 400, "bad_request", "Ожидается массив documents"); return;
        }
        std::vector<Doc> docs;
        for (auto& item : body["documents"]) docs.push_back(doc_from_json(item));
        std::pair<int,int> r;
        {
            std::unique_lock lk(g_mu);
            r = g_index.add_documents(std::move(docs));
        }
        json out;
        out["indexed"] = r.first;
        out["total"] = r.second;
        send_json(res, 200, out);
    });

    svr.Delete("/v1/documents", [](const httplib::Request&, httplib::Response& res) {
        { std::unique_lock lk(g_mu); g_index.clear(); }
        res.status = 204;
    });

    svr.Patch(R"(/v1/documents/(\d+))", [](const httplib::Request& req, httplib::Response& res) {
        long long id = std::stoll(req.matches[1]);
        json body;
        try { body = json::parse(req.body); }
        catch (...) { send_error(res, 400, "bad_request", "Некорректный JSON"); return; }
        double heat = 0;
        {
            std::unique_lock lk(g_mu);
            g_index.patch(id, body.value("likes", 0), body.value("bookmarks", 0), body.value("comments", 0));
            auto m = g_index.heat_for({id});
            heat = m.count(id) ? m[id] : 0.0;
        }
        json out; out["heat"] = heat;
        send_json(res, 200, out);
    });

    svr.Get("/v1/search", [](const httplib::Request& req, httplib::Response& res) {
        std::string q = req.get_param_value("q");
        std::string topic = req.has_param("topic") ? req.get_param_value("topic") : "";
        int limit = req.has_param("limit") ? std::atoi(req.get_param_value("limit").c_str()) : 20;
        if (limit <= 0) limit = 20;
        std::vector<Hit> hits; long long took = 0;
        {
            std::shared_lock lk(g_mu);
            hits = g_index.search(q, topic, 0);
            took = g_index.last_search_us();
        }
        int total = static_cast<int>(hits.size());
        if (static_cast<int>(hits.size()) > limit) hits.resize(limit);
        json arr = json::array();
        for (auto& h : hits) arr.push_back({ {"id", h.id}, {"score", h.score} });
        json out; out["hits"] = arr; out["total"] = total; out["took_us"] = took;
        send_json(res, 200, out);
    });

    svr.Get(R"(/v1/similar/(\d+))", [](const httplib::Request& req, httplib::Response& res) {
        long long id = std::stoll(req.matches[1]);
        int limit = req.has_param("limit") ? std::atoi(req.get_param_value("limit").c_str()) : 4;
        if (limit <= 0) limit = 4;
        std::vector<Hit> hits;
        { std::shared_lock lk(g_mu); hits = g_index.similar(id, limit); }
        json arr = json::array();
        for (auto& h : hits) arr.push_back({ {"id", h.id}, {"score", h.score} });
        json out; out["hits"] = arr;
        send_json(res, 200, out);
    });

    svr.Get("/v1/trending", [](const httplib::Request& req, httplib::Response& res) {
        int limit = req.has_param("limit") ? std::atoi(req.get_param_value("limit").c_str()) : 5;
        if (limit <= 0) limit = 5;
        std::vector<Story> stories;
        { std::shared_lock lk(g_mu); stories = g_index.trending(limit); }
        json arr = json::array();
        for (auto& s : stories) {
            json srcs = json::array();
            for (auto& x : s.sources) srcs.push_back(x);
            arr.push_back({ {"id", s.id}, {"heat", s.heat}, {"sources", srcs} });
        }
        json out; out["stories"] = arr;
        send_json(res, 200, out);
    });

    svr.Post("/v1/heat", [](const httplib::Request& req, httplib::Response& res) {
        json body;
        try { body = json::parse(req.body); }
        catch (...) { send_error(res, 400, "bad_request", "Некорректный JSON"); return; }
        std::vector<long long> ids;
        if (body.contains("ids") && body["ids"].is_array()) {
            for (auto& x : body["ids"]) ids.push_back(x.get<long long>());
        }
        std::unordered_map<long long, double> m;
        { std::shared_lock lk(g_mu); m = g_index.heat_for(ids); }
        json heat = json::object();
        for (long long id : ids) heat[std::to_string(id)] = m.count(id) ? m[id] : 0.0;
        json out; out["heat"] = heat;
        send_json(res, 200, out);
    });

    svr.Get("/health", [](const httplib::Request&, httplib::Response& res) {
        size_t docs = 0; long long ls = 0;
        { std::shared_lock lk(g_mu); docs = g_index.size(); ls = g_index.last_search_us(); }
        auto up = std::chrono::duration_cast<std::chrono::seconds>(std::chrono::steady_clock::now() - g_start).count();
        json out;
        out["status"] = "ok";
        out["documents"] = docs;
        out["last_search_us"] = ls;
        out["uptime_s"] = up;
        send_json(res, 200, out);
    });

    std::fprintf(stdout, "engine listening on %s:%d\n", host, port);
    std::fflush(stdout);
    if (!svr.listen(host, port)) {
        std::fprintf(stderr, "engine: failed to bind %s:%d\n", host, port);
        return 1;
    }
    return 0;
}
