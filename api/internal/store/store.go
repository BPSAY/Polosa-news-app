package store

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	_ "modernc.org/sqlite"

	"polosa/api/internal/model"
)

// Store wraps the SQLite database. Only the Go service ever touches it.
type Store struct {
	db *sql.DB
}

// IngestArticle is the normalized article produced by the RSS collector.
type IngestArticle struct {
	Topic       string
	Title       string
	Summary     string
	ImageURL    *string
	Source      string
	URL         string
	PublishedAt time.Time
}

// New opens (or creates) the database and runs migrations.
func New(path string) (*Store, error) {
	dsn := path
	if !strings.Contains(path, "?") {
		dsn = path + "?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(ON)"
	}
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	s := &Store{db: db}
	if err := s.migrate(); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

func (s *Store) Close() error { return s.db.Close() }

func (s *Store) migrate() error {
	schema := []string{
		`CREATE TABLE IF NOT EXISTS articles (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			topic TEXT NOT NULL,
			title TEXT NOT NULL,
			summary TEXT NOT NULL DEFAULT '',
			image_url TEXT,
			source TEXT NOT NULL,
			url TEXT NOT NULL,
			url_hash TEXT NOT NULL UNIQUE,
			published_at TEXT NOT NULL,
			fetched_at TEXT NOT NULL,
			likes INTEGER NOT NULL DEFAULT 0,
			comments INTEGER NOT NULL DEFAULT 0,
			demo INTEGER NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL
		)`,
		`CREATE INDEX IF NOT EXISTS idx_articles_topic_pub ON articles(topic, published_at DESC, id DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_articles_pub ON articles(published_at DESC, id DESC)`,
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL,
			email TEXT NOT NULL UNIQUE,
			password_hash TEXT NOT NULL,
			created_at TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS sessions (
			token_hash TEXT PRIMARY KEY,
			user_id INTEGER NOT NULL,
			created_at TEXT NOT NULL,
			expires_at TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS likes (
			user_id INTEGER NOT NULL,
			article_id INTEGER NOT NULL,
			created_at TEXT NOT NULL,
			PRIMARY KEY(user_id, article_id)
		)`,
		`CREATE TABLE IF NOT EXISTS bookmarks (
			user_id INTEGER NOT NULL,
			article_id INTEGER NOT NULL,
			created_at TEXT NOT NULL,
			PRIMARY KEY(user_id, article_id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_id, created_at DESC)`,
		`CREATE TABLE IF NOT EXISTS comments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			article_id INTEGER NOT NULL,
			user_id INTEGER NOT NULL,
			text TEXT NOT NULL,
			created_at TEXT NOT NULL
		)`,
		`CREATE INDEX IF NOT EXISTS idx_comments_article ON comments(article_id, created_at)`,
		`CREATE TABLE IF NOT EXISTS feed_status (
			slug TEXT PRIMARY KEY,
			topic TEXT NOT NULL,
			source TEXT NOT NULL,
			url TEXT NOT NULL,
			last_ok INTEGER NOT NULL DEFAULT 0,
			last_error TEXT NOT NULL DEFAULT '',
			item_count INTEGER NOT NULL DEFAULT 0,
			last_run_at TEXT NOT NULL DEFAULT '',
			last_duration_ms INTEGER NOT NULL DEFAULT 0
		)`,
	}
	for _, q := range schema {
		if _, err := s.db.Exec(q); err != nil {
			return fmt.Errorf("migrate: %w", err)
		}
	}
	return nil
}

func hashURL(u string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(u)))
	return hex.EncodeToString(sum[:])
}

func fmtTime(t time.Time) string { return t.UTC().Format(time.RFC3339) }

func parseTime(s string) time.Time {
	t, err := time.Parse(time.RFC3339, s)
	if err != nil {
		return time.Time{}
	}
	return t
}

// ErrNotFound is returned when a row does not exist.
var ErrNotFound = errors.New("not found")

// SaveArticles inserts articles that are not yet known (dedup by URL hash)
// and returns the ids of the rows it actually inserted.
func (s *Store) SaveArticles(items []IngestArticle, demo bool) ([]int64, error) {
	now := fmtTime(time.Now())
	var newIDs []int64
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	demoInt := 0
	if demo {
		demoInt = 1
	}
	for _, it := range items {
		if strings.TrimSpace(it.URL) == "" || strings.TrimSpace(it.Title) == "" {
			continue
		}
		var img any
		if it.ImageURL != nil && *it.ImageURL != "" {
			img = *it.ImageURL
		}
		res, err := tx.Exec(`INSERT OR IGNORE INTO articles
			(topic,title,summary,image_url,source,url,url_hash,published_at,fetched_at,likes,comments,demo,created_at)
			VALUES (?,?,?,?,?,?,?,?,?,0,0,?,?)`,
			it.Topic, it.Title, it.Summary, img, it.Source, it.URL, hashURL(it.URL),
			fmtTime(it.PublishedAt), now, demoInt, now)
		if err != nil {
			return nil, err
		}
		n, _ := res.RowsAffected()
		if n > 0 {
			id, _ := res.LastInsertId()
			newIDs = append(newIDs, id)
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return newIDs, nil
}

// CountArticles returns the total number of stored articles.
func (s *Store) CountArticles() (int, error) {
	var n int
	err := s.db.QueryRow(`SELECT COUNT(*) FROM articles`).Scan(&n)
	return n, err
}

// CountDemo returns the number of demo articles present.
func (s *Store) CountDemo() (int, error) {
	var n int
	err := s.db.QueryRow(`SELECT COUNT(*) FROM articles WHERE demo=1`).Scan(&n)
	return n, err
}

// DeleteDemo removes all demo articles and returns how many were deleted.
func (s *Store) DeleteDemo() (int, error) {
	res, err := s.db.Exec(`DELETE FROM articles WHERE demo=1`)
	if err != nil {
		return 0, err
	}
	n, _ := res.RowsAffected()
	return int(n), nil
}

const articleCols = "a.id,a.topic,a.title,a.summary,a.image_url,a.source,a.url,a.published_at,a.likes,a.comments,a.demo"

func scanArticle(sc interface{ Scan(dest ...any) error }) (*model.Article, error) {
	var a model.Article
	var img sql.NullString
	var pub string
	var demo int
	err := sc.Scan(&a.ID, &a.Topic, &a.Title, &a.Summary, &img, &a.Source, &a.URL,
		&pub, &a.Likes, &a.Comments, &demo)
	if err != nil {
		return nil, err
	}
	if img.Valid && img.String != "" {
		v := img.String
		a.ImageURL = &v
	}
	a.PublishedAt = parseTime(pub)
	a.Demo = demo != 0
	return &a, nil
}

func scanArticleRank(sc interface{ Scan(dest ...any) error }) (*model.Article, error) {
	var a model.Article
	var img sql.NullString
	var pub string
	var demo int
	var rn int
	err := sc.Scan(&a.ID, &a.Topic, &a.Title, &a.Summary, &img, &a.Source, &a.URL,
		&pub, &a.Likes, &a.Comments, &demo, &rn)
	if err != nil {
		return nil, err
	}
	if img.Valid && img.String != "" {
		v := img.String
		a.ImageURL = &v
	}
	a.PublishedAt = parseTime(pub)
	a.Demo = demo != 0
	return &a, nil
}

// applyViewerState fills the liked/bookmarked flags for a viewer (0 = anonymous).
func (s *Store) applyViewerState(a *model.Article, userID int64) {
	if userID == 0 {
		return
	}
	var one int
	if err := s.db.QueryRow("SELECT 1 FROM likes WHERE user_id=? AND article_id=?", userID, a.ID).Scan(&one); err == nil {
		a.Liked = true
	}
	if err := s.db.QueryRow("SELECT 1 FROM bookmarks WHERE user_id=? AND article_id=?", userID, a.ID).Scan(&one); err == nil {
		a.Bookmarked = true
	}
}

// viewerJoin returns SQL that selects a.article_id from likes/bookmarks for the user.
func (s *Store) GetArticle(id int64, userID int64) (*model.Article, error) {
	row := s.db.QueryRow("SELECT "+articleCols+" FROM articles a WHERE a.id=?", id)
	a, err := scanArticle(row)
	if err != nil {
		return nil, ErrNotFound
	}
	s.applyViewerState(a, userID)
	return a, nil
}

// FeedPage is one page of the ordered feed.
type FeedPage struct {
	Items      []model.Article
	NextCursor string
}

// FeedQuery describes a feed request. Cursor=="" means the first page.
// Without a topic the feed is built in rounds (rank = newest position per topic).
type FeedQuery struct {
	Topic    string
	Cursor   string
	Limit    int
	ViewerID int64
}

// DecodeCursor parses an opaque cursor "v1:<unix>:<offset>".
func DecodeCursor(c string) (time.Time, int, error) {
	if c == "" {
		return time.Time{}, 0, nil
	}
	parts := strings.Split(c, ":")
	if len(parts) != 3 || parts[0] != "v1" {
		return time.Time{}, 0, errors.New("bad cursor")
	}
	var sec int64
	var off int
	if _, err := fmt.Sscanf(parts[1], "%d", &sec); err != nil {
		return time.Time{}, 0, errors.New("bad cursor")
	}
	if _, err := fmt.Sscanf(parts[2], "%d", &off); err != nil {
		return time.Time{}, 0, errors.New("bad cursor")
	}
	return time.Unix(sec, 0).UTC(), off, nil
}

// EncodeCursor builds an opaque cursor from the request time and offset.
func EncodeCursor(t time.Time, offset int) string {
	return fmt.Sprintf("v1:%d:%d", t.Unix(), offset)
}

// Feed returns one page of the feed. Articles fetched after the request's
// anchor time are ignored so that new arrivals never shift pages.
func (s *Store) Feed(q FeedQuery) (*FeedPage, error) {
	if q.Limit <= 0 || q.Limit > 100 {
		q.Limit = 30
	}
	anchor, offset, err := DecodeCursor(q.Cursor)
	if err != nil {
		return nil, err
	}
	if q.Cursor == "" {
		// First request: fix the anchor to now so later arrivals never shift pages.
		anchor = time.Now().UTC()
		offset = 0
	}
	anchorSQL := " AND a.fetched_at <= ?"
	args := []any{fmtTime(anchor)}
	var rows *sql.Rows
	if q.Topic != "" {
		qs := "SELECT " + articleCols + ", ROW_NUMBER() OVER (ORDER BY a.published_at DESC, a.id DESC) AS rn FROM articles a WHERE a.topic = ?" + anchorSQL + " ORDER BY rn LIMIT ? OFFSET ?"
		all := append([]any{q.Topic}, args...)
		all = append(all, q.Limit, offset)
		rows, err = s.db.Query(qs, all...)
	} else {
		qs := "SELECT " + articleCols + ", rn FROM (SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.topic ORDER BY a.published_at DESC, a.id DESC) AS rn FROM articles a WHERE 1=1" + anchorSQL + ") a ORDER BY rn, a.published_at DESC, a.id DESC LIMIT ? OFFSET ?"
		all := args
		all = append(all, q.Limit, offset)
		rows, err = s.db.Query(qs, all...)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	page := &FeedPage{Items: []model.Article{}}
	for rows.Next() {
		a, err := scanArticleRank(rows)
		if err != nil {
			return nil, err
		}
		page.Items = append(page.Items, *a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(page.Items) == q.Limit {
		page.NextCursor = EncodeCursor(anchor, offset+len(page.Items))
	}
	for i := range page.Items {
		s.applyViewerState(&page.Items[i], q.ViewerID)
	}
	return page, nil
}
