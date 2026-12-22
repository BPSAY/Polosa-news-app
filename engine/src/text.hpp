#pragma once
// Russian-aware text utilities: UTF-8 decoding to code points, lowercasing,
// yo->ye normalization, stop words and light stemming. Byte-level std::tolower
// corrupts Cyrillic (two bytes per letter), so everything works on code points.
#include <string>
#include <vector>
#include <unordered_set>
#include <algorithm>

namespace polosa {

using Codepoints = std::vector<char32_t>;

inline Codepoints utf8_decode(const std::string& s) {
    Codepoints out;
    out.reserve(s.size());
    size_t i = 0, n = s.size();
    while (i < n) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        char32_t cp = 0;
        int len = 1;
        if (c < 0x80) { cp = c; len = 1; }
        else if ((c >> 5) == 0x06) { cp = c & 0x1F; len = 2; }
        else if ((c >> 4) == 0x0E) { cp = c & 0x0F; len = 3; }
        else if ((c >> 3) == 0x1E) { cp = c & 0x07; len = 4; }
        else { // invalid byte, skip
            i++; continue;
        }
        if (i + len > n) { break; }
        for (int k = 1; k < len; k++) {
            unsigned char cc = static_cast<unsigned char>(s[i + k]);
            cp = (cp << 6) | (cc & 0x3F);
        }
        out.push_back(cp);
        i += len;
    }
    return out;
}

inline std::string utf8_encode(char32_t cp) {
    std::string s;
    if (cp < 0x80) {
        s.push_back(static_cast<char>(cp));
    } else if (cp < 0x800) {
        s.push_back(static_cast<char>(0xC0 | (cp >> 6)));
        s.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp < 0x10000) {
        s.push_back(static_cast<char>(0xE0 | (cp >> 12)));
        s.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        s.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else {
        s.push_back(static_cast<char>(0xF0 | (cp >> 18)));
        s.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
        s.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        s.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    }
    return s;
}

inline std::string utf8_encode(const Codepoints& cps) {
    std::string s;
    for (char32_t c : cps) s += utf8_encode(c);
    return s;
}

// Lowercase Latin and Cyrillic, map yo (U+0451/U+0401) to ye, keep the letter count.
inline char32_t lower_cp(char32_t c) {
    if (c >= U'A' && c <= U'Z') return c + 0x20;
    if (c >= 0x0410 && c <= 0x042F) return c + 0x20; // Cyrillic capital -> small
    if (c == 0x0401) return 0x0435;                  // Yo (cap) -> ye
    if (c == 0x0451) return 0x0435;                  // yo (small) -> ye
    return c;
}

inline bool is_letter_or_digit(char32_t c) {
    if (c >= U'a' && c <= U'z') return true;
    if (c >= U'0' && c <= U'9') return true;
    if (c >= 0x0430 && c <= 0x044F) return true; // Cyrillic small (incl. ye)
    if (c == 0x0451) return true;                // yo (kept for safety)
    return false;
}

// Common Russian stop words. Kept short; enough to remove noise.
inline const std::unordered_set<std::string>& stopwords() {
    static const std::unordered_set<std::string> sw = {
        "и","в","во","не","что","он","на","я","с","со","как","а","то","все","она",
        "так","его","но","да","ты","к","у","же","вы","за","бы","по","только","ее",
        "мне","было","вот","от","меня","нет","о","из","ему","теперь","когда",
        "даже","ну","вдруг","ли","если","уже","или","ни","быть","был","него","до",
        "вас","нибудь","опять","уж","вам","ведь","там","потом","себя","ничего","ей",
        "может","они","тут","где","есть","надо","ней","для","мы","тебя","их","чем",
        "была","сам","чтоб","без","будто","чего","раз","тоже","себе","под","будет",
        "ж","тогда","кто","этот","того","потому","этого","какой","совсем","ним",
        "здесь","этом","один","почти","мой","тем","чтобы","нее","сейчас","были",
        "куда","зачем","всех","никогда","можно","при","наконец","два","об","другой",
        "хоть","после","над","больше","тот","через","эти","нас","про","всего","них",
        "какая","много","разве","три","эту","моя","впрочем","хорошо","свою","этой",
        "перед","иногда","лучше","чуть","том","нельзя","такой","им","более","всегда",
        "конечно","всю","между","это","её","их","также","бы","этого","который",
        "которая","которые","которых","этим","этих","the","a","an","of","to","in","and","is","for","on","with"
    };
    return sw;
}

// Light Russian stemmer: drop common endings but never shrink below 4 letters,
// so "заражения" and "заражение" collapse to the same stem "заражен".
inline const std::vector<Codepoints>& stem_endings() {
    static std::vector<Codepoints> endings;
    if (endings.empty()) {
        const char* raw[] = {
            "ыми","ими","его","ого","ему","ому","ыми","ая","яя","ое","ее","ые","ие",
            "ой","ый","ий","ую","юю","ов","ев","ам","ям","ах","ях","ия","ию","ии",
            "ей","ем","ом","им","ым","ье","ья","ью","и","ы","а","я","у","ю","е","о","ь"
        };
        for (auto p : raw) endings.push_back(utf8_decode(p));
    }
    return endings;
}

inline bool ends_with(const Codepoints& w, const Codepoints& suf) {
    if (suf.size() > w.size()) return false;
    size_t off = w.size() - suf.size();
    for (size_t i = 0; i < suf.size(); i++) {
        if (w[off + i] != suf[i]) return false;
    }
    return true;
}

inline Codepoints stem_cp(const Codepoints& w) {
    if (w.size() <= 4) return w; // keep short words (e.g. "еще"), never below 4 letters
    for (const auto& suf : stem_endings()) {
        if (ends_with(w, suf)) {
            Codepoints cand(w.begin(), w.end() - suf.size());
            if (cand.size() >= 4) return cand;
        }
    }
    return w;
}

inline std::string stem(const std::string& word) {
    return utf8_encode(stem_cp(utf8_decode(word)));
}

// Tokenize into stemmed, lowercased terms without stop words.
inline std::vector<std::string> tokenize(const std::string& text) {
    Codepoints cps = utf8_decode(text);
    std::vector<std::string> out;
    Codepoints cur;
    auto flush = [&]() {
        if (!cur.empty()) {
            std::string w = utf8_encode(cur);
            if (!stopwords().count(w)) {
                out.push_back(stem(w));
            }
            cur.clear();
        }
    };
    for (char32_t c : cps) {
        char32_t lc = lower_cp(c);
        if (is_letter_or_digit(lc)) {
            cur.push_back(lc);
        } else {
            flush();
        }
    }
    flush();
    return out;
}

} // namespace polosa
