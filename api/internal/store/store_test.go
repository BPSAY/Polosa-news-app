package store

import (
	"fmt"
	"path/filepath"
	"testing"
	"time"
)

func newTestStore(t *testing.T) *Store {
	t.Helper()
	st, err := New(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(func() { st.Close() })
	return st
}

func mkArticles(topic string, n int, base time.Time) []IngestArticle {
	out := make([]IngestArticle, n)
	for i := 0; i < n; i++ {
		out[i] = IngestArticle{
			Topic:       topic,
			Title:       fmt.Sprintf("%s %d", topic, i),
			Summary:     "x",
			Source:      topic,
			URL:         fmt.Sprintf("https://e/%s/%d", topic, i),
			PublishedAt: base.Add(time.Duration(i) * time.Minute),
		}
	}
	return out
}

// TestRoundOrder checks that the unfiltered feed interleaves one article per
// topic per round instead of dumping the newest topic first.
func TestRoundOrder(t *testing.T) {
	st := newTestStore(t)
	base := time.Date(2026, 12, 22, 8, 0, 0, 0, time.UTC)
	// sport has the newest batch; others are older.
	if _, err := st.SaveArticles(mkArticles("sport", 10, base.Add(60*time.Minute)), false); err != nil {
		t.Fatal(err)
	}
	if _, err := st.SaveArticles(mkArticles("tech", 6, base), false); err != nil {
		t.Fatal(err)
	}
	if _, err := st.SaveArticles(mkArticles("science", 4, base.Add(10*time.Minute)), false); err != nil {
		t.Fatal(err)
	}
	page, err := st.Feed(FeedQuery{Limit: 15})
	if err != nil {
		t.Fatal(err)
	}
	// In the first 3 rounds we expect one article of each topic in each round.
	seenFirstThree := map[string]int{}
	for i := 0; i < 9 && i < len(page.Items); i++ {
		seenFirstThree[page.Items[i].Topic]++
	}
	for _, topic := range []string{"sport", "tech", "science"} {
		if seenFirstThree[topic] != 3 {
			t.Errorf("round order: expected 3 %s in first 3 rounds, got %d", topic, seenFirstThree[topic])
		}
	}
	// The very first item must be the newest of each topic's first article set:
	// sport round1 is newest overall, so it leads.
	if page.Items[0].Topic != "sport" {
		t.Errorf("expected sport first, got %s", page.Items[0].Topic)
	}
}

// TestTopicOrderNewestFirst checks a single-topic feed is strictly newest-first.
func TestTopicOrderNewestFirst(t *testing.T) {
	st := newTestStore(t)
	base := time.Date(2026, 12, 22, 8, 0, 0, 0, time.UTC)
	if _, err := st.SaveArticles(mkArticles("tech", 8, base), false); err != nil {
		t.Fatal(err)
	}
	page, err := st.Feed(FeedQuery{Topic: "tech", Limit: 30})
	if err != nil {
		t.Fatal(err)
	}
	for i := 1; i < len(page.Items); i++ {
		if page.Items[i].PublishedAt.After(page.Items[i-1].PublishedAt) {
			t.Fatalf("topic feed not newest-first at %d", i)
		}
	}
	if len(page.Items) != 8 {
		t.Fatalf("expected 8, got %d", len(page.Items))
	}
}

// TestStablePages checks that articles arriving after the first page do not
// shift pages and that nothing repeats across pages.
func TestStablePages(t *testing.T) {
	st := newTestStore(t)
	base := time.Date(2026, 12, 22, 8, 0, 0, 0, time.UTC)
	var all []IngestArticle
	for i := 0; i < 45; i++ {
		all = append(all, IngestArticle{
			Topic:       []string{"tech", "science", "world", "sport", "culture"}[i%5],
			Title:       fmt.Sprintf("a%d", i),
			Summary:     "x",
			Source:      "s",
			URL:         fmt.Sprintf("https://e/%d", i),
			PublishedAt: base.Add(time.Duration(i) * time.Minute),
		})
	}
	if _, err := st.SaveArticles(all, false); err != nil {
		t.Fatal(err)
	}
	page1, err := st.Feed(FeedQuery{Limit: 30})
	if err != nil {
		t.Fatal(err)
	}
	if len(page1.Items) != 30 {
		t.Fatalf("page1 len %d", len(page1.Items))
	}
	if page1.NextCursor == "" {
		t.Fatal("expected a next cursor")
	}
	// Simulate a fresh arrival fetched after page 1 (newer than everything).
	time.Sleep(1100 * time.Millisecond) // ensure fetched_at is later
	extra := IngestArticle{
		Topic: "tech", Title: "NEW", Summary: "x", Source: "s",
		URL: "https://e/new", PublishedAt: base.Add(1000 * time.Minute),
	}
	if _, err := st.SaveArticles([]IngestArticle{extra}, false); err != nil {
		t.Fatal(err)
	}
	page2, err := st.Feed(FeedQuery{Limit: 30, Cursor: page1.NextCursor})
	if err != nil {
		t.Fatal(err)
	}
	seen := map[int64]bool{}
	for _, a := range page1.Items {
		seen[a.ID] = true
	}
	for _, a := range page2.Items {
		if seen[a.ID] {
			t.Fatalf("article %d repeated across pages", a.ID)
		}
		if a.Title == "NEW" {
			t.Fatalf("new arrival leaked into page 2 despite cursor")
		}
	}
	if len(page1.Items)+len(page2.Items) != 45 {
		t.Fatalf("expected 45 total across pages, got %d", len(page1.Items)+len(page2.Items))
	}
}

