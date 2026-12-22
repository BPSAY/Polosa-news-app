package server

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"polosa/api/internal/engine"
	"polosa/api/internal/model"
	"polosa/api/internal/rss"
	"polosa/api/internal/store"
)

// Server holds all dependencies of the HTTP API.
type Server struct {
	Store     *store.Store
	Engine    *engine.Client
	Collector *rss.Collector
	Feeds     []rss.FeedConfig
	Started   time.Time
	Log       *log.Logger
	http      *http.Client
}

// New builds a Server. The engine client may point at a host that is down.
func New(st *store.Store, ec *engine.Client, col *rss.Collector, feeds []rss.FeedConfig, logger *log.Logger) *Server {
	return &Server{
		Store:     st,
		Engine:    ec,
		Collector: col,
		Feeds:     feeds,
		Started:   time.Now(),
		Log:       logger,
		http:      &http.Client{Timeout: 12 * time.Second},
	}
}

type ctxKey string

const userKey ctxKey = "user"

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

// Router wires all routes and wraps them with logging and CORS.
func (s *Server) Router() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	mux.HandleFunc("GET /api/v1/articles", s.handleFeed)
	mux.HandleFunc("GET /api/v1/articles/{id}", s.handleArticle)
	mux.HandleFunc("GET /api/v1/articles/{id}/similar", s.handleSimilar)
	mux.HandleFunc("GET /api/v1/articles/{id}/comments", s.handleComments)
	mux.HandleFunc("POST /api/v1/articles/{id}/comments", s.handleAddComment)
	mux.HandleFunc("PUT /api/v1/articles/{id}/like", s.handleLike(true))
	mux.HandleFunc("DELETE /api/v1/articles/{id}/like", s.handleLike(false))
	mux.HandleFunc("PUT /api/v1/articles/{id}/bookmark", s.handleBookmark(true))
	mux.HandleFunc("DELETE /api/v1/articles/{id}/bookmark", s.handleBookmark(false))

	mux.HandleFunc("GET /api/v1/search", s.handleSearch)
	mux.HandleFunc("GET /api/v1/trending", s.handleTrending)

	mux.HandleFunc("POST /api/v1/auth/register", s.handleRegister)
	mux.HandleFunc("POST /api/v1/auth/login", s.handleLogin)
	mux.HandleFunc("POST /api/v1/auth/logout", s.handleLogout)
	mux.HandleFunc("GET /api/v1/me", s.handleMe)
	mux.HandleFunc("GET /api/v1/me/bookmarks", s.handleMyBookmarks)

	mux.HandleFunc("GET /api/v1/status", s.handleStatus)

	return s.withCORS(s.withLogging(mux))
}

func (s *Server) withLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: 200}
		next.ServeHTTP(rec, r)
		dur := time.Since(start)
		s.Log.Printf("%s %s %d %s", r.Method, r.URL.RequestURI(), rec.status, dur.Round(time.Microsecond))
	})
}

func (s *Server) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && allowedOrigin(origin) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,PATCH,OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization,Content-Type")
		w.Header().Set("Access-Control-Max-Age", "600")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func allowedOrigin(origin string) bool {
	// Allow any localhost / loopback dev origin (Vite, Expo web, tests).
	for _, p := range []string{"http://localhost", "http://127.0.0.1", "https://localhost", "https://127.0.0.1"} {
		if strings.HasPrefix(origin, p+":") || origin == p {
			return true
		}
	}
	return false
}

// --- auth helpers ---

func hashToken(tok string) string {
	sum := sha256.Sum256([]byte(tok))
	return hex.EncodeToString(sum[:])
}

func randomToken() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// currentUser resolves the optional Bearer session user (nil when absent).
func (s *Server) currentUser(r *http.Request) *model.User {
	h := r.Header.Get("Authorization")
	if !strings.HasPrefix(h, "Bearer ") {
		return nil
	}
	tok := strings.TrimSpace(strings.TrimPrefix(h, "Bearer "))
	if tok == "" {
		return nil
	}
	uid, err := s.Store.SessionUser(hashToken(tok))
	if err != nil {
		return nil
	}
	u, err := s.Store.GetUserByID(uid)
	if err != nil {
		return nil
	}
	return u
}

// requireUser writes 401 and returns nil when the session is missing.
func (s *Server) requireUser(w http.ResponseWriter, r *http.Request) *model.User {
	u := s.currentUser(r)
	if u == nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Требуется вход в аккаунт", nil)
		return nil
	}
	return u
}

func userID(u *model.User) int64 {
	if u == nil {
		return 0
	}
	return u.ID
}

// --- JSON helpers ---

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if v != nil {
		_ = json.NewEncoder(w).Encode(v)
	}
}

// ErrorBody is the single error shape shared with the C++ engine.
type ErrorBody struct {
	Error ErrorDetail `json:"error"`
}

// ErrorDetail carries the code, a user-facing Russian message and field errors.
type ErrorDetail struct {
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

func writeError(w http.ResponseWriter, status int, code, message string, fields map[string]string) {
	writeJSON(w, status, ErrorBody{Error: ErrorDetail{Code: code, Message: message, Fields: fields}})
}

func pathID(r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		return 0, false
	}
	return id, true
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<20))
	dec.DisallowUnknownFields()
	return dec.Decode(dst)
}

func withTimeout(ctx context.Context, d time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeout(ctx, d)
}
