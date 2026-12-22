#include <iostream>
#include <cassert>
#include <cmath>
#include <ctime>

#include "text.hpp"
#include "index.hpp"

using namespace polosa;

static int g_fail = 0;
#define CHECK(cond) do { if(!(cond)){ std::cerr << "FAIL: " #cond " (line " << __LINE__ << ")\n"; g_fail++; } } while (0)

static long long ts(long long offset) { return static_cast<long long>(std::time(nullptr)) + offset; }

static void test_russian_morphology() {
    auto a = tokenize("заражения");
    auto b = tokenize("заражение");
    CHECK(a.size() == 1 && b.size() == 1);
    CHECK(a.size() == b.size() && a[0] == b[0]);
    std::cout << "  zara -> " << (a.empty()?"":a[0]) << " / " << (b.empty()?"":b[0]) << "\n";

    auto c = tokenize("еще");
    auto d = tokenize("ещё");
    CHECK(c.size() == 1 && d.size() == 1);
    CHECK(!c.empty() && !d.empty() && c[0] == d[0]);
    std::cout << "  eshe -> " << (c.empty()?"":c[0]) << " / " << (d.empty()?"":d[0]) << "\n";

    auto e = tokenize("Заражение");
    auto f = tokenize("ЗАРАЖЕНИЕ");
    CHECK(!e.empty() && !f.empty() && e[0] == f[0]);

    auto g = tokenize("и в на новости");
    CHECK(g.size() == 1 && g[0] == stem("новости"));
}

static void test_search_morphology() {
    Index idx;
    Doc d1; d1.id=1; d1.topic="science"; d1.title="Новое заражение обнаружено"; d1.summary="учёные нашли заражение"; d1.source="Naked Science"; d1.published=ts(-3600);
    Doc d2; d2.id=2; d2.topic="tech"; d2.title="Ещё один смартфон"; d2.summary="вышел новый телефон"; d2.source="iXBT"; d2.published=ts(-7200);
    Doc d3; d3.id=3; d3.topic="world"; d3.title="Климат меняется"; d3.summary="переговоры о климате"; d3.source="OON"; d3.published=ts(-1800);
    idx.add_documents({d1,d2,d3});

    auto hits = idx.search("заражения", "", 10);
    CHECK(!hits.empty() && hits[0].id == 1);

    auto h2 = idx.search("еще", "", 10);
    CHECK(!h2.empty() && h2[0].id == 2);

    auto h3 = idx.search("смартфон", "science", 10);
    CHECK(h3.empty());
}

static void test_story_and_heat() {
    Index idx;
    Doc a; a.id=10; a.topic="world"; a.title="Наводнение в регионе: помощь пострадавшим";
    a.summary="гуманитарные агентства направили продовольствие пострадавшим от наводнения";
    a.source="Novosti OON"; a.published=ts(-3600); a.likes=2; a.comments=1;
    Doc b; b.id=11; b.topic="world"; b.title="Наводнение в регионе: помощь пострадавшим";
    b.summary="гуманитарные агентства направили продовольствие пострадавшим от наводнения";
    b.source="Anadolu"; b.published=ts(-3500);
    idx.add_documents({a,b});

    auto stories = idx.trending(5);
    CHECK(stories.size() == 1);
    if (!stories.empty()) CHECK(stories[0].sources.size() == 2);

    auto heat = idx.heat_for({10, 11});
    CHECK(heat.count(10) && heat[10] > 4.0 && heat[10] < 7.5);
    std::cout << "  heat(10) = " << (heat.count(10)?heat[10]:-1) << "\n";

    Index idx2;
    Doc c; c.id=20; c.topic="tech"; c.title="Смартфон представлен"; c.summary="новый флагман"; c.source="iXBT"; c.published=ts(-100);
    Doc d; d.id=21; d.topic="sport"; d.title="Матч завершился победой"; d.summary="гол в овертайме"; d.source="Chempionat"; d.published=ts(-100);
    idx2.add_documents({c,d});
    auto s2 = idx2.trending(5);
    CHECK(s2.size() == 2);
}

static void test_similar() {
    Index idx;
    Doc a; a.id=1; a.topic="tech"; a.title="Новый смартфон с камерой"; a.summary="обзор флагманского смартфона камеры"; a.source="iXBT"; a.published=ts(-100);
    Doc b; b.id=2; b.topic="tech"; b.title="Обзор смартфона: камера"; b.summary="флагманский смартфон камеры обзор"; b.source="3DNews"; b.published=ts(-90);
    Doc c; c.id=3; c.topic="sport"; c.title="Футбольный матч"; c.summary="голы и счёт матча"; c.source="Chempionat"; c.published=ts(-80);
    idx.add_documents({a,b,c});
    auto sim = idx.similar(1, 4);
    CHECK(!sim.empty() && sim[0].id == 2);
}

static void test_clear_and_patch() {
    Index idx;
    Doc a; a.id=1; a.topic="tech"; a.title="x y z"; a.summary="a b c"; a.source="s"; a.published=ts(-10);
    auto r = idx.add_documents({a});
    CHECK(r.second == 1);
    idx.patch(1, 5, 0, 0);
    auto h = idx.heat_for({1});
    CHECK(h.count(1) && h[1] > 0);
    idx.clear();
    CHECK(idx.size() == 0);
    auto miss = idx.heat_for({1});
    CHECK(miss.count(1) && miss[1] == 0.0);
}

int main() {
    std::cout << "engine tests\n";
    test_russian_morphology();
    test_search_morphology();
    test_story_and_heat();
    test_similar();
    test_clear_and_patch();
    if (g_fail == 0) { std::cout << "ALL PASSED\n"; return 0; }
    std::cout << g_fail << " FAILED\n";
    return 1;
}
