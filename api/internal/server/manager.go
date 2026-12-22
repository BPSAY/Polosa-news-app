package server

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"time"

	"polosa/api/internal/model"
	"polosa/api/internal/rss"
	"polosa/api/internal/store"
)

// Manager runs the background collection loop, demo seeding and the engine
// resync watchdog. It is the only place that mutates the engine index wholesale.
type Manager struct {
	srv      *Server
	seedPath string
	feedsRaw string
}

// NewManager builds a Manager around a Server.
func NewManager(srv *Server, seedPath, feedsPath string) *Manager {
	return &Manager{srv: srv, seedPath: seedPath, feedsRaw: feedsPath}
}

// Start launches the background loops.
func (m *Manager) Start() {
	go m.collectLoop()
	go m.watchdogLoop()
}

func (m *Manager) collectLoop() {
	// Initial run shortly after start.
	m.collect()
	ticker := time.NewTicker(10 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		m.collect()
	}
}

func (m *Manager) watchdogLoop() {
	m.ensureIndexed()
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		m.ensureIndexed()
	}
}

// ensureIndexed resends every document to the engine when it holds fewer
// articles than the database (e.g. the engine just started empty).
func (m *Manager) ensureIndexed() {
	if m.srv.Engine == nil {
		return
	}
	count, err := m.srv.Store.CountArticles()
	if err != nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	h, err := m.srv.Engine.Health(ctx)
	if err != nil {
		return // engine down; keep serving from the database
	}
	if h.Documents >= count {
		return
	}
	m.fullResync()
}

// fullResync clears the engine index and pushes every article.
func (m *Manager) fullResync() {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	if err := m.srv.Engine.Clear(ctx); err != nil {
		return
	}
	docs, err := m.srv.Store.AllDocuments()
	if err != nil {
		return
	}
	for start := 0; start < len(docs); start += 200 {
		end := start + 200
		if end > len(docs) {
			end = len(docs)
		}
		_, _ = m.srv.Engine.Push(ctx, docs[start:end])
	}
}

// collect fetches all feeds, stores new articles, updates feed status and
// handles the demo -> real transition.
func (m *Manager) collect() {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	results := m.srv.Collector.FetchAll(ctx)

	anyReal := false
	var fresh []store.IngestArticle
	for _, res := range results {
		row := store.FeedStatusRow{
			Slug:       res.Config.Slug,
			Topic:      res.Config.Topic,
			Source:     res.Config.Source,
			URL:        res.Config.URL,
			LastOK:     res.OK,
			LastError:  res.Err,
			ItemCount:  res.ItemCount,
			LastRunAt:  time.Now().UTC().Format(time.RFC3339),
			DurationMS: int(res.Duration.Milliseconds()),
		}
		_ = m.srv.Store.SetFeedStatus(row)
		if res.OK && len(res.Articles) > 0 {
			anyReal = true
			fresh = append(fresh, res.Articles...)
		}
	}

	if !anyReal {
		// No source reachable: seed demo articles only if the DB is empty.
		count, _ := m.srv.Store.CountArticles()
		if count == 0 {
			m.seedDemo()
		}
		return
	}

	// Real data available. If we were in demo mode, drop the demo articles,
	// clear the index and send everything again.
	demoCount, _ := m.srv.Store.CountDemo()
	wasDemo := demoCount > 0

	newIDs, err := m.srv.Store.SaveArticles(fresh, false)
	if err != nil {
		m.srv.Log.Printf("save articles: %v", err)
		return
	}
	if wasDemo {
		_, _ = m.srv.Store.DeleteDemo()
		m.fullResync()
		m.srv.Log.Printf("real data arrived: dropped %d demo articles, resynced index", demoCount)
		return
	}
	if len(newIDs) > 0 {
		// Push only the newly inserted articles to the engine.
		docs, err := m.srv.Store.DocumentsByIDs(newIDs)
		if err == nil {
			pctx, pcancel := context.WithTimeout(context.Background(), 20*time.Second)
			defer pcancel()
			_, _ = m.srv.Engine.Push(pctx, docs)
		}
		m.srv.Log.Printf("collected %d new articles", len(newIDs))
	}
}

type seedItem struct {
	Topic      string `json:"topic"`
	Title      string `json:"title"`
	Summary    string `json:"summary"`
	Source     string `json:"source"`
	URL        string `json:"url"`
	ImageURL   string `json:"image_url"`
	OffsetMin  int    `json:"offset_minutes"`
}

// seedDemo loads invented articles from the seed directory (six per topic).
func (m *Manager) seedDemo() {
	files, err := filepath.Glob(filepath.Join(m.seedPath, "*.json"))
	if err != nil || len(files) == 0 {
		m.srv.Log.Printf("no seed files in %s", m.seedPath)
		return
	}
	var items []seedItem
	for _, f := range files {
		data, err := os.ReadFile(f)
		if err != nil {
			continue
		}
		var part []seedItem
		if err := json.Unmarshal(data, &part); err != nil {
			m.srv.Log.Printf("seed %s: %v", f, err)
			continue
		}
		items = append(items, part...)
	}
	now := time.Now().UTC()
	ingest := make([]store.IngestArticle, 0, len(items))
	for _, it := range items {
		var img *string
		if it.ImageURL != "" {
			u := it.ImageURL
			img = &u
		}
		ingest = append(ingest, store.IngestArticle{
			Topic:       it.Topic,
			Title:       it.Title,
			Summary:     it.Summary,
			ImageURL:    img,
			Source:      it.Source,
			URL:         it.URL,
			PublishedAt: now.Add(-time.Duration(it.OffsetMin) * time.Minute),
		})
	}
	ids, err := m.srv.Store.SaveArticles(ingest, true)
	if err != nil {
		m.srv.Log.Printf("seed demo: %v", err)
		return
	}
	docs, _ := m.srv.Store.DocumentsByIDs(ids)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	_, _ = m.srv.Engine.Push(ctx, docs)
	m.srv.Log.Printf("seeded %d demo articles", len(ids))
}

var _ = model.TopicTech
var _ = rss.StripHTML
