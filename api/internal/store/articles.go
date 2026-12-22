package store

import (
	"strings"

	"polosa/api/internal/model"
)

// ArticleCounts returns likes, bookmarks and comments counters for an article.
func (s *Store) ArticleCounts(articleID int64) (likes, bookmarks, comments int, err error) {
	var bm int
	err = s.db.QueryRow("SELECT a.likes, a.comments, (SELECT COUNT(*) FROM bookmarks b WHERE b.article_id=a.id) FROM articles a WHERE a.id=?", articleID).Scan(&likes, &comments, &bm)
	return likes, bm, comments, err
}

const docCols = "a.id,a.topic,a.title,a.summary,a.source,a.published_at,a.likes,a.comments,(SELECT COUNT(*) FROM bookmarks b WHERE b.article_id=a.id)"

func scanDoc(sc interface{ Scan(dest ...any) error }) (model.Document, error) {
	var d model.Document
	var pub string
	err := sc.Scan(&d.ID, &d.Topic, &d.Title, &d.Summary, &d.Source, &pub, &d.Likes, &d.Comments, &d.Bookmarks)
	if err != nil {
		return d, err
	}
	d.PublishedAt = parseTime(pub)
	return d, nil
}

// AllDocuments returns every article as an engine document for a full resync.
func (s *Store) AllDocuments() ([]model.Document, error) {
	rows, err := s.db.Query("SELECT " + docCols + " FROM articles a")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Document{}
	for rows.Next() {
		d, err := scanDoc(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// DocumentsByIDs returns documents for the given article ids.
func (s *Store) DocumentsByIDs(ids []int64) ([]model.Document, error) {
	if len(ids) == 0 {
		return []model.Document{}, nil
	}
	ph := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",")
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	rows, err := s.db.Query("SELECT "+docCols+" FROM articles a WHERE a.id IN ("+ph+")", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Document{}
	for rows.Next() {
		d, err := scanDoc(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// ArticlesByIDs loads full articles for the given ids into a map keyed by id.
func (s *Store) ArticlesByIDs(ids []int64, userID int64) (map[int64]model.Article, error) {
	res := map[int64]model.Article{}
	if len(ids) == 0 {
		return res, nil
	}
	ph := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",")
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	rows, err := s.db.Query("SELECT "+articleCols+" FROM articles a WHERE a.id IN ("+ph+")", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		a, err := scanArticle(rows)
		if err != nil {
			return nil, err
		}
		res[a.ID] = *a
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for id := range res {
		a := res[id]
		s.applyViewerState(&a, userID)
		res[id] = a
	}
	return res, nil
}

// FeedStatusRow is a stored per-feed status.
type FeedStatusRow struct {
	Slug       string
	Topic      string
	Source     string
	URL        string
	LastOK     bool
	LastError  string
	ItemCount  int
	LastRunAt  string
	DurationMS int
}

// SetFeedStatus upserts the last result of one feed.
func (s *Store) SetFeedStatus(r FeedStatusRow) error {
	ok := 0
	if r.LastOK {
		ok = 1
	}
	_, err := s.db.Exec(`INSERT INTO feed_status(slug,topic,source,url,last_ok,last_error,item_count,last_run_at,last_duration_ms)
		VALUES (?,?,?,?,?,?,?,?,?)
		ON CONFLICT(slug) DO UPDATE SET topic=excluded.topic,source=excluded.source,url=excluded.url,
		last_ok=excluded.last_ok,last_error=excluded.last_error,item_count=excluded.item_count,
		last_run_at=excluded.last_run_at,last_duration_ms=excluded.last_duration_ms`,
		r.Slug, r.Topic, r.Source, r.URL, ok, r.LastError, r.ItemCount, r.LastRunAt, r.DurationMS)
	return err
}

// FeedStatuses returns all stored feed statuses ordered by slug.
func (s *Store) FeedStatuses() ([]FeedStatusRow, error) {
	rows, err := s.db.Query("SELECT slug,topic,source,url,last_ok,last_error,item_count,last_run_at,last_duration_ms FROM feed_status ORDER BY slug")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []FeedStatusRow{}
	for rows.Next() {
		var r FeedStatusRow
		var ok int
		if err := rows.Scan(&r.Slug, &r.Topic, &r.Source, &r.URL, &ok, &r.LastError, &r.ItemCount, &r.LastRunAt, &r.DurationMS); err != nil {
			return nil, err
		}
		r.LastOK = ok == 1
		out = append(out, r)
	}
	return out, rows.Err()
}
