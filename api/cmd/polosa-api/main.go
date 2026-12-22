package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"polosa/api/internal/engine"
	"polosa/api/internal/rss"
	"polosa/api/internal/server"
	"polosa/api/internal/store"
)

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func main() {
	logger := log.New(os.Stdout, "api ", log.LstdFlags|log.Lmicroseconds)

	dbPath := env("DB_PATH", "/data/polosa.db")
	engineURL := env("ENGINE_URL", "http://engine:8090")
	feedsPath := env("FEEDS_PATH", "/app/feeds.json")
	seedPath := env("SEED_DIR", "/app/seed")
	addr := env("LISTEN", ":8080")

	st, err := store.New(dbPath)
	if err != nil {
		logger.Fatalf("open db: %v", err)
	}
	defer st.Close()

	feeds, err := rss.LoadFeeds(feedsPath)
	if err != nil {
		logger.Printf("warning: cannot load feeds.json: %v", err)
	}
	col := rss.NewCollector(feeds)
	ec := engine.New(engineURL)
	srv := server.New(st, ec, col, feeds, logger)

	mgr := server.NewManager(srv, seedPath, feedsPath)
	mgr.Start()

	httpServer := &http.Server{
		Addr:         addr,
		Handler:      srv.Router(),
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
	}

	logger.Printf("listening on %s (engine %s)", addr, engineURL)
	if err := httpServer.ListenAndServe(); err != nil {
		logger.Fatalf("http: %v", err)
	}
}
