package rss

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net/http"
	"os"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/mmcdole/gofeed"

	"polosa/api/internal/store"
)

// FeedConfig is one entry in feeds.json.
type FeedConfig struct {
	Slug   string `json:"slug"`
	Topic  string `json:"topic"`
	Source string `json:"source"`
	URL    string `json:"url"`
}

// LoadFeeds reads feeds.json.
func LoadFeeds(path string) ([]FeedConfig, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var feeds []FeedConfig
	if err := json.Unmarshal(data, &feeds); err != nil {
		return nil, err
	}
	return feeds, nil
}

// FetchResult is the outcome of a single feed fetch.
type FetchResult struct {
	Config     FeedConfig
	Articles   []store.IngestArticle
	OK         bool
	Err        string
	Duration   time.Duration
	ItemCount  int
}

var (
	reTag     = regexp.MustCompile(`(?s)<[^>]*>`)
	reSpace   = regexp.MustCompile(`\s+`)
	reImgSrc  = regexp.MustCompile(`(?i)<img[^>]+src=["']([^"']+)["']`)
	reScript  = regexp.MustCompile(`(?is)<(script|style)[^>]*>.*?</(script|style)>`)
	reBreak   = regexp.MustCompile(`(?i)</(p|div|br|h[1-6]|li|tr|td)>`)
)

// StripHTML converts an HTML fragment to plain text and decodes entities.
func StripHTML(s string) string {
	if s == "" {
		return ""
	}
	s = reScript.ReplaceAllString(s, " ")
	s = reBreak.ReplaceAllString(s, " ")
	s = reTag.ReplaceAllString(s, " ")
	s = html.UnescapeString(s)
	s = strings.ReplaceAll(s, "\u00a0", " ")
	s = strings.ReplaceAll(s, "\u200b", "")
	s = reSpace.ReplaceAllString(s, " ")
	return strings.TrimSpace(s)
}

// firstImageURL tries to pull the first image from an HTML fragment.
func firstImageURL(s string) string {
	m := reImgSrc.FindStringSubmatch(s)
	if len(m) == 2 {
		return strings.TrimSpace(html.UnescapeString(m[1]))
	}
	return ""
}

// TruncateWords cuts s to at most max runes on a word boundary (with an ellipsis).
func TruncateWords(s string, max int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	runes := []rune(s)
	cut := runes[:max]
	// back up to the previous space so we never split a word
	for i := len(cut) - 1; i > 0; i-- {
		if cut[i] == ' ' {
			cut = cut[:i]
			break
		}
	}
	out := strings.TrimRight(string(cut), " ,.;:—-–")
	return out + "…"
}

// Normalize converts a parsed feed into ingest articles (newest max items).
func Normalize(cfg FeedConfig, items []*gofeed.Item, max int) []store.IngestArticle {
	// sort newest first
	sorted := make([]*gofeed.Item, 0, len(items))
	for _, it := range items {
		if it == nil {
			continue
		}
		sorted = append(sorted, it)
	}
	sort.SliceStable(sorted, func(i, j int) bool {
		return itemTime(sorted[i]).After(itemTime(sorted[j]))
	})
	if max > 0 && len(sorted) > max {
		sorted = sorted[:max]
	}
	out := make([]store.IngestArticle, 0, len(sorted))
	for _, it := range sorted {
		title := strings.TrimSpace(StripHTML(it.Title))
		link := strings.TrimSpace(it.Link)
		if title == "" || link == "" {
			continue
		}
		// Summary: description first, then content (iXBT leaves description empty).
		rawSummary := it.Description
		if strings.TrimSpace(StripHTML(rawSummary)) == "" {
			rawSummary = it.Content
		}
		summary := TruncateWords(StripHTML(rawSummary), 500)

		// Image: gofeed item.Image (enclosures/media), else first <img> in content.
		var img *string
		if it.Image != nil && strings.TrimSpace(it.Image.URL) != "" {
			u := strings.TrimSpace(it.Image.URL)
			img = &u
		} else if u := firstImageURL(it.Content); u != "" {
			img = &u
		} else if u := firstImageURL(it.Description); u != "" {
			img = &u
		}

		out = append(out, store.IngestArticle{
			Topic:       cfg.Topic,
			Title:       title,
			Summary:     summary,
			ImageURL:    img,
			Source:      cfg.Source,
			URL:         link,
			PublishedAt: itemTime(it),
		})
	}
	return out
}

func itemTime(it *gofeed.Item) time.Time {
	if it.PublishedParsed != nil {
		return it.PublishedParsed.UTC()
	}
	if it.UpdatedParsed != nil {
		return it.UpdatedParsed.UTC()
	}
	return time.Now().UTC()
}

// ParseContent parses a raw RSS/Atom document into ingest articles.
func ParseContent(cfg FeedConfig, data []byte, max int) ([]store.IngestArticle, error) {
	fp := gofeed.NewParser()
	feed, err := fp.Parse(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	return Normalize(cfg, feed.Items, max), nil
}

// Collector fetches all configured feeds in parallel.
type Collector struct {
	Feeds  []FeedConfig
	Client *http.Client
	Max    int
}

// NewCollector builds a collector with a 15s per-request timeout.
func NewCollector(feeds []FeedConfig) *Collector {
	return &Collector{
		Feeds:  feeds,
		Client: &http.Client{Timeout: 15 * time.Second},
		Max:    40,
	}
}

func (c *Collector) fetchOne(ctx context.Context, cfg FeedConfig) FetchResult {
	start := time.Now()
	res := FetchResult{Config: cfg}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, cfg.URL, nil)
	if err != nil {
		res.Err = err.Error()
		res.Duration = time.Since(start)
		return res
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; PolosaBot/1.0; +https://polosa.local)")
	req.Header.Set("Accept", "application/rss+xml, application/xml, text/xml, */*")
	resp, err := c.Client.Do(req)
	if err != nil {
		res.Err = err.Error()
		res.Duration = time.Since(start)
		return res
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		res.Err = fmt.Sprintf("http %d", resp.StatusCode)
		res.Duration = time.Since(start)
		return res
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		res.Err = err.Error()
		res.Duration = time.Since(start)
		return res
	}
	arts, err := ParseContent(cfg, data, c.Max)
	if err != nil {
		res.Err = err.Error()
		res.Duration = time.Since(start)
		return res
	}
	res.Articles = arts
	res.OK = true
	res.ItemCount = len(arts)
	res.Duration = time.Since(start)
	return res
}

// FetchAll fetches every feed in parallel and returns one result per feed.
func (c *Collector) FetchAll(ctx context.Context) []FetchResult {
	results := make([]FetchResult, len(c.Feeds))
	done := make(chan struct{}, len(c.Feeds))
	for i, cfg := range c.Feeds {
		go func(i int, cfg FeedConfig) {
			results[i] = c.fetchOne(ctx, cfg)
			done <- struct{}{}
		}(i, cfg)
	}
	for range c.Feeds {
		<-done
	}
	return results
}
