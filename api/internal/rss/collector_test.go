package rss

import (
	"os"
	"path/filepath"
	"testing"
)

func loadSample(t *testing.T, slug string) []byte {
	t.Helper()
	p := filepath.Join("..", "..", "testdata", slug+".xml")
	data, err := os.ReadFile(p)
	if err != nil {
		t.Fatalf("read %s: %v", p, err)
	}
	return data
}

var testFeeds = map[string]FeedConfig{
	"3dnews":      {Slug: "3dnews", Topic: "tech", Source: "3DNews"},
	"ixbt":        {Slug: "ixbt", Topic: "tech", Source: "iXBT"},
	"nakedscience": {Slug: "nakedscience", Topic: "science", Source: "Naked Science"},
	"naukatv":     {Slug: "naukatv", Topic: "science", Source: "Наука ТВ"},
	"un":          {Slug: "un", Topic: "world", Source: "Новости ООН"},
	"anadolu":     {Slug: "anadolu", Topic: "world", Source: "Анадолу"},
	"championat":  {Slug: "championat", Topic: "sport", Source: "Чемпионат"},
	"sportexpress": {Slug: "sportexpress", Topic: "sport", Source: "Спорт-Экспресс"},
	"artnewspaper": {Slug: "artnewspaper", Topic: "culture", Source: "The Art Newspaper Russia"},
	"kanobu":      {Slug: "kanobu", Topic: "culture", Source: "Канобу"},
}

func TestParseAllSamples(t *testing.T) {
	for slug, cfg := range testFeeds {
		t.Run(slug, func(t *testing.T) {
			data := loadSample(t, slug)
			arts, err := ParseContent(cfg, data, 40)
			if err != nil {
				t.Fatalf("parse: %v", err)
			}
			if len(arts) == 0 {
				t.Fatalf("no articles")
			}
			if len(arts) > 40 {
				t.Fatalf("expected <=40 articles, got %d", len(arts))
			}
			withImg := 0
			for _, a := range arts {
				if a.Topic != cfg.Topic {
					t.Fatalf("wrong topic %q", a.Topic)
				}
				if a.Title == "" || a.URL == "" {
					t.Fatalf("empty title or url")
				}
				if a.Summary != "" && containsHTML(a.Summary) {
					t.Fatalf("summary still has html: %q", a.Summary)
				}
				if a.PublishedAt.IsZero() {
					t.Fatalf("zero published time")
				}
				if a.ImageURL != nil {
					withImg++
				}
			}
			t.Logf("%s: %d articles, %d with image", slug, len(arts), withImg)
			if slug == "anadolu" || slug == "sportexpress" {
				if withImg != 0 {
					t.Errorf("expected no images, got %d", withImg)
				}
			}
			if slug == "sportexpress" && len(arts) != 40 {
				t.Errorf("expected 40 (capped), got %d", len(arts))
			}
		})
	}
}

func containsHTML(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] == '<' {
			return true
		}
	}
	return false
}

func TestIXBTUsesContent(t *testing.T) {
	data := loadSample(t, "ixbt")
	arts, err := ParseContent(testFeeds["ixbt"], data, 40)
	if err != nil {
		t.Fatal(err)
	}
	// iXBT leaves description empty and puts text in content.
	nonEmpty := 0
	for _, a := range arts {
		if a.Summary != "" {
			nonEmpty++
		}
	}
	if nonEmpty == 0 {
		t.Fatal("expected summaries from content for iXBT")
	}
}

func TestTruncateWords(t *testing.T) {
	s := "слово ещё слово ещё слово ещё слово"
	got := TruncateWords(s, 15)
	if len([]rune(got)) > 16 {
		t.Fatalf("too long: %q", got)
	}
	if got[len(got)-1] == ' ' {
		t.Fatalf("trailing space: %q", got)
	}
}

func TestStripHTML(t *testing.T) {
	in := "<p>Привет &laquo;мир&raquo;</p><script>x()</script><p>ещё</p>"
	out := StripHTML(in)
	if out != "Привет «мир» ещё" {
		t.Fatalf("got %q", out)
	}
}
