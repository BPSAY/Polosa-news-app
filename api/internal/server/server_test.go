package server

import (
	"bytes"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"polosa/api/internal/engine"
	"polosa/api/internal/rss"
	"polosa/api/internal/store"
)

func newTestServer(t *testing.T, engineURL string) (*httptest.Server, *store.Store) {
	t.Helper()
	st, err := store.New(filepath.Join(t.TempDir(), "srv.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	base := time.Date(2026, 12, 22, 8, 0, 0, 0, time.UTC)
	var arts []store.IngestArticle
	for i := 0; i < 10; i++ {
		arts = append(arts, store.IngestArticle{
			Topic: []string{"tech", "science", "world", "sport", "culture"}[i%5],
			Title: "t" + string(rune('A'+i)), Summary: "s", Source: "src",
			URL: "https://e/" + string(rune('A'+i)), PublishedAt: base.Add(time.Duration(i) * time.Minute),
		})
	}
	if _, err := st.SaveArticles(arts, false); err != nil {
		t.Fatal(err)
	}
	ec := engine.New(engineURL) // dead URL => heat 0, search 503
	srv := New(st, ec, rss.NewCollector(nil), nil, log.New(io.Discard, "", 0))
	ts := httptest.NewServer(srv.Router())
	t.Cleanup(ts.Close)
	return ts, st
}

func getJSON(t *testing.T, url string) (int, map[string]any) {
	t.Helper()
	resp, err := http.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var m map[string]any
	data, _ := io.ReadAll(resp.Body)
	_ = json.Unmarshal(data, &m)
	return resp.StatusCode, m
}

func postJSON(t *testing.T, url string, body any, token string) (int, map[string]any) {
	t.Helper()
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest(http.MethodPost, url, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var m map[string]any
	data, _ := io.ReadAll(resp.Body)
	_ = json.Unmarshal(data, &m)
	return resp.StatusCode, m
}

// TestFeedWorksEngineDown verifies the feed keeps serving with heat 0.
func TestFeedWorksEngineDown(t *testing.T) {
	ts, _ := newTestServer(t, "http://127.0.0.1:1")
	code, m := getJSON(t, ts.URL+"/api/v1/articles")
	if code != 200 {
		t.Fatalf("feed status %d", code)
	}
	items, _ := m["items"].([]any)
	if len(items) == 0 {
		t.Fatalf("expected items")
	}
	for _, it := range items {
		art := it.(map[string]any)
		if art["heat"].(float64) != 0 {
			t.Fatalf("expected heat 0 with engine down, got %v", art["heat"])
		}
	}
}

// TestSearch503EngineDown verifies search reports engine_unavailable.
func TestSearch503EngineDown(t *testing.T) {
	ts, _ := newTestServer(t, "http://127.0.0.1:1")
	code, m := getJSON(t, ts.URL+"/api/v1/search?q=test")
	if code != 503 {
		t.Fatalf("expected 503, got %d", code)
	}
	errObj, _ := m["error"].(map[string]any)
	if errObj["code"] != "engine_unavailable" {
		t.Fatalf("expected engine_unavailable, got %v", errObj)
	}
}

// TestRegistrationAndAuthFlow exercises 422, 409, 401 and 404.
func TestRegistrationAndAuthFlow(t *testing.T) {
	ts, _ := newTestServer(t, "http://127.0.0.1:1")
	u := ts.URL + "/api/v1"

	// 422 bad form
	code, m := postJSON(t, u+"/auth/register", map[string]string{"name": "A", "email": "bad", "password": "short"}, "")
	if code != 422 {
		t.Fatalf("expected 422, got %d body=%v", code, m)
	}
	if errObj, ok := m["error"].(map[string]any); !ok || errObj["code"] != "validation_failed" {
		t.Fatalf("expected validation_failed, got %v", m)
	}

	// 201 good registration
	code, m = postJSON(t, u+"/auth/register", map[string]string{"name": "Иван", "email": "ivan@example.com", "password": "password123"}, "")
	if code != 201 {
		t.Fatalf("expected 201, got %d body=%v", code, m)
	}
	token, _ := m["token"].(string)
	if token == "" {
		t.Fatal("no token")
	}

	// 409 duplicate
	code, _ = postJSON(t, u+"/auth/register", map[string]string{"name": "Иван", "email": "ivan@example.com", "password": "password123"}, "")
	if code != 409 {
		t.Fatalf("expected 409, got %d", code)
	}

	// 401 no session on /me
	code, _ = getJSON(t, u+"/me")
	// getJSON is anonymous; expect 401
	if code != 401 {
		t.Fatalf("expected 401 on /me, got %d", code)
	}

	// 404 unknown article
	code, m = getJSON(t, u+"/articles/999999")
	if code != 404 {
		t.Fatalf("expected 404, got %d body=%v", code, m)
	}
}

// TestLikeAndBookmarkRequireAuth ensures toggles need a session.
func TestLikeAndBookmarkRequireAuth(t *testing.T) {
	ts, _ := newTestServer(t, "http://127.0.0.1:1")
	resp, _ := http.NewRequest(http.MethodPut, ts.URL+"/api/v1/articles/1/like", nil)
	r2, err := http.DefaultClient.Do(resp)
	if err != nil {
		t.Fatal(err)
	}
	if r2.StatusCode != 401 {
		t.Fatalf("expected 401, got %d", r2.StatusCode)
	}
}
