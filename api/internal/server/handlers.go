package server

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"polosa/api/internal/model"
	"polosa/api/internal/store"
)

var emailRe = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)

const sessionTTL = 30 * 24 * time.Hour

// --- heat ---

func (s *Server) attachHeat(ctx context.Context, items []model.Article) {
	if len(items) == 0 || s.Engine == nil {
		return
	}
	ids := make([]int64, len(items))
	for i := range items {
		ids[i] = items[i].ID
	}
	c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	heat, err := s.Engine.Heat(c, ids)
	if err != nil {
		return // engine down: leave heat at 0
	}
	for i := range items {
		if v, ok := heat[strconv.FormatInt(items[i].ID, 10)]; ok {
			items[i].Heat = v
		}
	}
}

// syncCounters pushes the article's fresh counters to the engine without
// blocking the HTTP response.
func (s *Server) syncCounters(articleID int64) {
	if s.Engine == nil {
		return
	}
	go func() {
		likes, bm, comments, err := s.Store.ArticleCounts(articleID)
		if err != nil {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = s.Engine.Patch(ctx, articleID, likes, bm, comments)
	}()
}

// --- feed ---

func (s *Server) handleFeed(w http.ResponseWriter, r *http.Request) {
	topic := r.URL.Query().Get("topic")
	if topic != "" && !model.ValidTopic(topic) {
		writeError(w, http.StatusBadRequest, "validation_failed", "Неизвестная тема", map[string]string{"topic": "Неизвестная тема"})
		return
	}
	cur := r.URL.Query().Get("cursor")
	viewer := s.currentUser(r)
	page, err := s.Store.Feed(store.FeedQuery{Topic: topic, Cursor: cur, Limit: 30, ViewerID: userID(viewer)})
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad_cursor", "Некорректный курсор", nil)
		return
	}
	s.attachHeat(r.Context(), page.Items)
	writeJSON(w, http.StatusOK, map[string]any{"items": page.Items, "next_cursor": page.NextCursor})
}

func (s *Server) handleArticle(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
		return
	}
	viewer := s.currentUser(r)
	a, err := s.Store.GetArticle(id, userID(viewer))
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
		return
	}
	items := []model.Article{*a}
	s.attachHeat(r.Context(), items)
	writeJSON(w, http.StatusOK, items[0])
}

func (s *Server) handleSimilar(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
		return
	}
	if _, err := s.Store.GetArticle(id, 0); err != nil {
		writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
		return
	}
	viewer := s.currentUser(r)
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()
	hits, err := s.Engine.Similar(ctx, id, 4)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "engine_unavailable", "Похожие новости временно недоступны", nil)
		return
	}
	ids := make([]int64, 0, len(hits))
	for _, h := range hits {
		ids = append(ids, h.ID)
	}
	byID, err := s.Store.ArticlesByIDs(ids, userID(viewer))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	items := make([]model.Article, 0, len(ids))
	for _, h := range hits {
		if a, ok := byID[h.ID]; ok {
			items = append(items, a)
		}
	}
	s.attachHeat(r.Context(), items)
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) handleSearch(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	topic := r.URL.Query().Get("topic")
	if topic != "" && !model.ValidTopic(topic) {
		writeError(w, http.StatusBadRequest, "validation_failed", "Неизвестная тема", map[string]string{"topic": "Неизвестная тема"})
		return
	}
	if q == "" {
		writeJSON(w, http.StatusOK, map[string]any{"items": []model.Article{}, "total": 0})
		return
	}
	viewer := s.currentUser(r)
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()
	res, err := s.Engine.Search(ctx, q, topic, 30)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "engine_unavailable", "Поиск временно недоступен", nil)
		return
	}
	ids := make([]int64, 0, len(res.Hits))
	for _, h := range res.Hits {
		ids = append(ids, h.ID)
	}
	byID, err := s.Store.ArticlesByIDs(ids, userID(viewer))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	items := make([]model.Article, 0, len(ids))
	for _, h := range res.Hits {
		if a, ok := byID[h.ID]; ok {
			items = append(items, a)
		}
	}
	s.attachHeat(r.Context(), items)
	writeJSON(w, http.StatusOK, map[string]any{"items": items, "total": res.Total, "took_us": res.TookUs})
}

func (s *Server) handleTrending(w http.ResponseWriter, r *http.Request) {
	viewer := s.currentUser(r)
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()
	res, err := s.Engine.Trending(ctx, 5)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "engine_unavailable", "Сейчас в тренде недоступно", nil)
		return
	}
	type trendingItem struct {
		Article model.Article `json:"article"`
		Sources []string      `json:"sources"`
	}
	ids := make([]int64, 0, len(res.Stories))
	for _, st := range res.Stories {
		ids = append(ids, st.ID)
	}
	byID, err := s.Store.ArticlesByIDs(ids, userID(viewer))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	items := []trendingItem{}
	for _, st := range res.Stories {
		a, ok := byID[st.ID]
		if !ok {
			continue
		}
		a.Heat = st.Heat
		items = append(items, trendingItem{Article: a, Sources: st.Sources})
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// --- comments ---

func (s *Server) handleComments(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
		return
	}
	list, err := s.Store.Comments(id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": list})
}

func (s *Server) handleAddComment(w http.ResponseWriter, r *http.Request) {
	u := s.requireUser(w, r)
	if u == nil {
		return
	}
	id, ok := pathID(r)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
		return
	}
	var body struct {
		Text string `json:"text"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "Некорректный запрос", nil)
		return
	}
	text := strings.TrimSpace(body.Text)
	if text == "" || len([]rune(text)) > 2000 {
		writeError(w, http.StatusUnprocessableEntity, "validation_failed", "Проверьте поля формы", map[string]string{"text": "Введите текст комментария"})
		return
	}
	c, err := s.Store.AddComment(id, u.ID, text)
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
		return
	}
	s.syncCounters(id)
	writeJSON(w, http.StatusCreated, c)
}

// --- like / bookmark ---

func (s *Server) handleLike(on bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := s.requireUser(w, r)
		if u == nil {
			return
		}
		id, ok := pathID(r)
		if !ok {
			writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
			return
		}
		liked, likes, err := s.Store.SetLike(u.ID, id, on)
		if err != nil {
			writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
			return
		}
		s.syncCounters(id)
		writeJSON(w, http.StatusOK, map[string]any{"liked": liked, "likes": likes})
	}
}

func (s *Server) handleBookmark(on bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := s.requireUser(w, r)
		if u == nil {
			return
		}
		id, ok := pathID(r)
		if !ok {
			writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
			return
		}
		bookmarked, err := s.Store.SetBookmark(u.ID, id, on)
		if err != nil {
			writeError(w, http.StatusNotFound, "not_found", "Статья не найдена", nil)
			return
		}
		s.syncCounters(id)
		writeJSON(w, http.StatusOK, map[string]any{"bookmarked": bookmarked})
	}
}

// --- auth ---



func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "Некорректный запрос", nil)
		return
	}
	fields := map[string]string{}
	name := strings.TrimSpace(body.Name)
	email := strings.ToLower(strings.TrimSpace(body.Email))
	if len([]rune(name)) < 2 {
		fields["name"] = "Введите имя"
	}
	if !emailRe.MatchString(email) {
		fields["email"] = "Введите корректный адрес"
	}
	if len([]rune(body.Password)) < 8 {
		fields["password"] = "Пароль должен быть не короче 8 символов"
	}
	if len(fields) > 0 {
		writeError(w, http.StatusUnprocessableEntity, "validation_failed", "Проверьте поля формы", fields)
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(body.Password), bcrypt.DefaultCost)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	u, err := s.Store.CreateUser(name, email, string(hash))
	if errors.Is(err, store.ErrEmailTaken) {
		writeError(w, http.StatusConflict, "email_taken", "Этот адрес уже зарегистрирован", map[string]string{"email": "Этот адрес уже зарегистрирован"})
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	tok := randomToken()
	if err := s.Store.CreateSession(hashToken(tok), u.ID, sessionTTL); err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"token": tok, "user": u})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "Некорректный запрос", nil)
		return
	}
	u, hash, err := s.Store.GetUserByEmail(body.Email)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "Неверный e-mail или пароль", nil)
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(body.Password)) != nil {
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "Неверный e-mail или пароль", nil)
		return
	}
	tok := randomToken()
	if err := s.Store.CreateSession(hashToken(tok), u.ID, sessionTTL); err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"token": tok, "user": u})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	h := r.Header.Get("Authorization")
	if !strings.HasPrefix(h, "Bearer ") {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Требуется вход в аккаунт", nil)
		return
	}
	tok := strings.TrimSpace(strings.TrimPrefix(h, "Bearer "))
	if _, err := s.Store.SessionUser(hashToken(tok)); err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", "Требуется вход в аккаунт", nil)
		return
	}
	_ = s.Store.DeleteSession(hashToken(tok))
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	u := s.requireUser(w, r)
	if u == nil {
		return
	}
	writeJSON(w, http.StatusOK, u)
}

func (s *Server) handleMyBookmarks(w http.ResponseWriter, r *http.Request) {
	u := s.requireUser(w, r)
	if u == nil {
		return
	}
	items, err := s.Store.Bookmarks(u.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "Внутренняя ошибка", nil)
		return
	}
	s.attachHeat(r.Context(), items)
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}
