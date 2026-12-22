package server

import (
	"context"
	"net/http"
	"time"
)

func (s *Server) handleStatus(w http.ResponseWriter, r *http.Request) {
	count, _ := s.Store.CountArticles()
	rows, _ := s.Store.FeedStatuses()

	var lastRun time.Time
	var lastRunStr string
	feeds := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		if row.LastRunAt != "" {
			if t, err := time.Parse(time.RFC3339, row.LastRunAt); err == nil && t.After(lastRun) {
				lastRun = t
			}
			lastRunStr = row.LastRunAt
		}
		feeds = append(feeds, map[string]any{
			"slug":        row.Slug,
			"topic":       row.Topic,
			"source":      row.Source,
			"ok":          row.LastOK,
			"error":       row.LastError,
			"item_count":  row.ItemCount,
			"last_run_at": row.LastRunAt,
			"duration_ms": row.DurationMS,
		})
	}

	eng := map[string]any{"up": false}
	ctx, cancel := context.WithTimeout(r.Context(), 1*time.Second)
	defer cancel()
	if h, err := s.Engine.Health(ctx); err == nil {
		eng = map[string]any{
			"up":             true,
			"documents":      h.Documents,
			"last_search_us": h.LastSearchUs,
			"uptime_s":       h.UptimeS,
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"api": map[string]any{
			"articles":      count,
			"last_run_at":   lastRunStr,
			"uptime_s":      int64(time.Since(s.Started).Seconds()),
			"feeds":         feeds,
		},
		"engine": eng,
	})
}
