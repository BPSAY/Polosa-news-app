package model

import "time"

// Topic identifiers used across the system.
const (
	TopicTech    = "tech"
	TopicScience = "science"
	TopicWorld   = "world"
	TopicSport   = "sport"
	TopicCulture = "culture"
)

var Topics = []string{TopicTech, TopicScience, TopicWorld, TopicSport, TopicCulture}

func ValidTopic(t string) bool {
	for _, x := range Topics {
		if x == t {
			return true
		}
	}
	return false
}

// Article is the single public shape of an article everywhere in the system.
type Article struct {
	ID          int64     `json:"id"`
	Topic       string    `json:"topic"`
	Title       string    `json:"title"`
	Summary     string    `json:"summary"`
	ImageURL    *string   `json:"image_url"`
	Source      string    `json:"source"`
	URL         string    `json:"url"`
	PublishedAt time.Time `json:"published_at"`
	Likes       int       `json:"likes"`
	Comments    int       `json:"comments"`
	Liked       bool      `json:"liked"`
	Bookmarked  bool      `json:"bookmarked"`
	Heat        float64   `json:"heat"`
	Demo        bool      `json:"demo"`
}

// User is the public user shape (never exposes the password hash).
type User struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
}

// Comment is a single comment on an article.
type Comment struct {
	ID        int64     `json:"id"`
	ArticleID int64     `json:"article_id"`
	UserID    int64     `json:"user_id"`
	Author    string    `json:"author"`
	Text      string    `json:"text"`
	CreatedAt time.Time `json:"created_at"`
}

// Document is the payload Go sends to the C++ engine index.
type Document struct {
	ID          int64     `json:"id"`
	Topic       string    `json:"topic"`
	Title       string    `json:"title"`
	Summary     string    `json:"summary"`
	Source      string    `json:"source"`
	PublishedAt time.Time `json:"published_at"`
	Likes       int       `json:"likes"`
	Bookmarks   int       `json:"bookmarks"`
	Comments    int       `json:"comments"`
}
