package engine

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"polosa/api/internal/model"
)

// ErrUnavailable is returned when the engine cannot be reached or errors out.
var ErrUnavailable = errors.New("engine unavailable")

// Hit is one ranked id with a score.
type Hit struct {
	ID    int64   `json:"id"`
	Score float64 `json:"score"`
}

// SearchResponse is the answer of /v1/search.
type SearchResponse struct {
	Hits   []Hit `json:"hits"`
	Total  int   `json:"total"`
	TookUs int64 `json:"took_us"`
}

// Story is one trending entry.
type Story struct {
	ID      int64    `json:"id"`
	Heat    float64  `json:"heat"`
	Sources []string `json:"sources"`
}

// TrendingResponse is the answer of /v1/trending.
type TrendingResponse struct {
	Stories []Story `json:"stories"`
}

// Health is the answer of /health.
type Health struct {
	Status       string `json:"status"`
	Documents    int    `json:"documents"`
	LastSearchUs int64  `json:"last_search_us"`
	UptimeS      int64  `json:"uptime_s"`
}

// DocumentsResponse is the answer of PUT /v1/documents.
type DocumentsResponse struct {
	Indexed int `json:"indexed"`
	Total   int `json:"total"`
}

// Client talks to the C++ search engine.
type Client struct {
	Base string
	HTTP *http.Client
}

// New builds an engine client for a base URL like http://engine:8090.
func New(base string) *Client {
	return &Client{Base: strings.TrimRight(base, "/"), HTTP: &http.Client{Timeout: 10 * time.Second}}
}

func (c *Client) do(ctx context.Context, method, path string, body any, out any) error {
	var rdr *bytes.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rdr = bytes.NewReader(b)
	} else {
		rdr = bytes.NewReader(nil)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.Base+path, rdr)
	if err != nil {
		return err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return ErrUnavailable
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return ErrUnavailable
	}
	if out != nil {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			return ErrUnavailable
		}
	}
	return nil
}

// Push adds or updates documents.
func (c *Client) Push(ctx context.Context, docs []model.Document) (DocumentsResponse, error) {
	var out DocumentsResponse
	if len(docs) == 0 {
		return out, nil
	}
	err := c.do(ctx, http.MethodPut, "/v1/documents", map[string]any{"documents": docs}, &out)
	return out, err
}

// Clear empties the index.
func (c *Client) Clear(ctx context.Context) error {
	return c.do(ctx, http.MethodDelete, "/v1/documents", nil, nil)
}

// Patch updates counters for one document.
func (c *Client) Patch(ctx context.Context, id int64, likes, bookmarks, comments int) error {
	body := map[string]int{"likes": likes, "bookmarks": bookmarks, "comments": comments}
	return c.do(ctx, http.MethodPatch, "/v1/documents/"+strconv.FormatInt(id, 10), body, nil)
}

// Search runs a full-text query.
func (c *Client) Search(ctx context.Context, q, topic string, limit int) (SearchResponse, error) {
	var out SearchResponse
	v := url.Values{}
	v.Set("q", q)
	if topic != "" {
		v.Set("topic", topic)
	}
	if limit > 0 {
		v.Set("limit", strconv.Itoa(limit))
	}
	err := c.do(ctx, http.MethodGet, "/v1/search?"+v.Encode(), nil, &out)
	return out, err
}

// Similar returns articles similar to id.
func (c *Client) Similar(ctx context.Context, id int64, limit int) ([]Hit, error) {
	var out struct {
		Hits []Hit `json:"hits"`
	}
	path := "/v1/similar/" + strconv.FormatInt(id, 10)
	if limit > 0 {
		path += "?limit=" + strconv.Itoa(limit)
	}
	err := c.do(ctx, http.MethodGet, path, nil, &out)
	return out.Hits, err
}

// Trending returns trending stories.
func (c *Client) Trending(ctx context.Context, limit int) (TrendingResponse, error) {
	var out TrendingResponse
	path := "/v1/trending"
	if limit > 0 {
		path += "?limit=" + strconv.Itoa(limit)
	}
	err := c.do(ctx, http.MethodGet, path, nil, &out)
	return out, err
}

// Heat fetches heat for the given ids using a context with the caller's timeout.
func (c *Client) Heat(ctx context.Context, ids []int64) (map[string]float64, error) {
	out := struct {
		Heat map[string]float64 `json:"heat"`
	}{}
	if len(ids) == 0 {
		return map[string]float64{}, nil
	}
	err := c.do(ctx, http.MethodPost, "/v1/heat", map[string]any{"ids": ids}, &out)
	if err != nil {
		return nil, err
	}
	return out.Heat, nil
}

// Health reads the engine health endpoint.
func (c *Client) Health(ctx context.Context) (Health, error) {
	var out Health
	err := c.do(ctx, http.MethodGet, "/health", nil, &out)
	return out, err
}

// Ping verifies the engine is reachable; used for the status endpoint.
func (c *Client) Ping(ctx context.Context) error {
	return c.do(ctx, http.MethodGet, "/health", nil, nil)
}

var _ = fmt.Sprintf
