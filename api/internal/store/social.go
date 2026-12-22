package store

import (
	"strings"
	"time"

	"polosa/api/internal/model"
)

// CreateUser inserts a new user and returns it. Email is unique.
func (s *Store) CreateUser(name, email, passwordHash string) (*model.User, error) {
	now := fmtTime(time.Now())
	res, err := s.db.Exec("INSERT INTO users(name,email,password_hash,created_at) VALUES (?,?,?,?)",
		name, strings.ToLower(strings.TrimSpace(email)), passwordHash, now)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, ErrEmailTaken
		}
		return nil, err
	}
	id, _ := res.LastInsertId()
	return &model.User{ID: id, Name: name, Email: strings.ToLower(strings.TrimSpace(email))}, nil
}

// ErrEmailTaken is returned by CreateUser when the e-mail already exists.
var ErrEmailTaken = &StatusError{Code: "email_taken"}

// StatusError is a sentinel error carrying a stable code.
type StatusError struct {
	Code string
}

func (e *StatusError) Error() string { return e.Code }

// GetUserByEmail returns the user and its password hash (or ErrNotFound).
func (s *Store) GetUserByEmail(email string) (*model.User, string, error) {
	var u model.User
	var hash string
	err := s.db.QueryRow("SELECT id,name,email,password_hash FROM users WHERE email=?",
		strings.ToLower(strings.TrimSpace(email))).Scan(&u.ID, &u.Name, &u.Email, &hash)
	if err != nil {
		return nil, "", ErrNotFound
	}
	return &u, hash, nil
}

// GetUserByID returns the user by id, or ErrNotFound.
func (s *Store) GetUserByID(id int64) (*model.User, error) {
	var u model.User
	err := s.db.QueryRow("SELECT id,name,email FROM users WHERE id=?", id).Scan(&u.ID, &u.Name, &u.Email)
	if err != nil {
		return nil, ErrNotFound
	}
	return &u, nil
}

// CreateSession stores a hashed session token with an expiry.
func (s *Store) CreateSession(tokenHash string, userID int64, ttl time.Duration) error {
	now := time.Now()
	_, err := s.db.Exec("INSERT INTO sessions(token_hash,user_id,created_at,expires_at) VALUES (?,?,?,?)",
		tokenHash, userID, fmtTime(now), fmtTime(now.Add(ttl)))
	return err
}

// SessionUser returns the user id for a valid unexpired token hash, else ErrNotFound.
func (s *Store) SessionUser(tokenHash string) (int64, error) {
	var uid int64
	var exp string
	if err := s.db.QueryRow("SELECT user_id,expires_at FROM sessions WHERE token_hash=?", tokenHash).Scan(&uid, &exp); err != nil {
		return 0, ErrNotFound
	}
	if parseTime(exp).Before(time.Now()) {
		return 0, ErrNotFound
	}
	return uid, nil
}

// DeleteSession removes a session token.
func (s *Store) DeleteSession(tokenHash string) error {
	_, err := s.db.Exec("DELETE FROM sessions WHERE token_hash=?", tokenHash)
	return err
}

// SetLike toggles the viewer's like and returns liked state and count.
func (s *Store) SetLike(userID, articleID int64, on bool) (bool, int, error) {
	if err := s.ensureArticle(articleID); err != nil {
		return false, 0, err
	}
	if on {
		_, _ = s.db.Exec("INSERT OR IGNORE INTO likes(user_id,article_id,created_at) VALUES (?,?,?)",
			userID, articleID, fmtTime(time.Now()))
	} else {
		_, _ = s.db.Exec("DELETE FROM likes WHERE user_id=? AND article_id=?", userID, articleID)
	}
	var count int
	_ = s.db.QueryRow("SELECT COUNT(*) FROM likes WHERE article_id=?", articleID).Scan(&count)
	_, _ = s.db.Exec("UPDATE articles SET likes=? WHERE id=?", count, articleID)
	var liked int
	_ = s.db.QueryRow("SELECT 1 FROM likes WHERE user_id=? AND article_id=?", userID, articleID).Scan(&liked)
	return liked == 1, count, nil
}

// SetBookmark toggles the viewer's bookmark.
func (s *Store) SetBookmark(userID, articleID int64, on bool) (bool, error) {
	if err := s.ensureArticle(articleID); err != nil {
		return false, err
	}
	if on {
		_, _ = s.db.Exec("INSERT OR IGNORE INTO bookmarks(user_id,article_id,created_at) VALUES (?,?,?)",
			userID, articleID, fmtTime(time.Now()))
	} else {
		_, _ = s.db.Exec("DELETE FROM bookmarks WHERE user_id=? AND article_id=?", userID, articleID)
	}
	var bm int
	_ = s.db.QueryRow("SELECT 1 FROM bookmarks WHERE user_id=? AND article_id=?", userID, articleID).Scan(&bm)
	return bm == 1, nil
}

func (s *Store) ensureArticle(id int64) error {
	var one int
	if err := s.db.QueryRow("SELECT 1 FROM articles WHERE id=?", id).Scan(&one); err != nil {
		return ErrNotFound
	}
	return nil
}

// Bookmarks returns the user's bookmarked articles, newest bookmark first.
func (s *Store) Bookmarks(userID int64) ([]model.Article, error) {
	q := "SELECT " + articleCols + " FROM articles a JOIN bookmarks b ON b.article_id=a.id WHERE b.user_id=? ORDER BY b.created_at DESC, a.id DESC"
	rows, err := s.db.Query(q, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Article{}
	for rows.Next() {
		a, err := scanArticle(rows)
		if err != nil {
			return nil, err
		}
		a.Bookmarked = true
		out = append(out, *a)
	}
	return out, rows.Err()
}

// AddComment inserts a comment and returns it.
func (s *Store) AddComment(articleID, userID int64, text string) (*model.Comment, error) {
	if err := s.ensureArticle(articleID); err != nil {
		return nil, err
	}
	now := fmtTime(time.Now())
	var name string
	_ = s.db.QueryRow("SELECT name FROM users WHERE id=?", userID).Scan(&name)
	res, err := s.db.Exec("INSERT INTO comments(article_id,user_id,text,created_at) VALUES (?,?,?,?)",
		articleID, userID, text, now)
	if err != nil {
		return nil, err
	}
	id, _ := res.LastInsertId()
	var cnt int
	_ = s.db.QueryRow("SELECT COUNT(*) FROM comments WHERE article_id=?", articleID).Scan(&cnt)
	_, _ = s.db.Exec("UPDATE articles SET comments=? WHERE id=?", cnt, articleID)
	return &model.Comment{ID: id, ArticleID: articleID, UserID: userID, Author: name, Text: text, CreatedAt: parseTime(now)}, nil
}

// Comments returns comments for an article, oldest first.
func (s *Store) Comments(articleID int64) ([]model.Comment, error) {
	rows, err := s.db.Query("SELECT c.id,c.article_id,c.user_id,c.text,c.created_at,COALESCE(u.name,'') FROM comments c LEFT JOIN users u ON u.id=c.user_id WHERE c.article_id=? ORDER BY c.created_at ASC, c.id ASC", articleID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Comment{}
	for rows.Next() {
		var c model.Comment
		var created string
		if err := rows.Scan(&c.ID, &c.ArticleID, &c.UserID, &c.Text, &created, &c.Author); err != nil {
			return nil, err
		}
		c.CreatedAt = parseTime(created)
		out = append(out, c)
	}
	return out, rows.Err()
}

