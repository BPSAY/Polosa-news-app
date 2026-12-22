export type Topic = "tech" | "science" | "world" | "sport" | "culture";

export interface Article {
  id: number;
  topic: Topic;
  title: string;
  summary: string;
  image_url: string | null;
  source: string;
  url: string;
  published_at: string;
  likes: number;
  comments: number;
  liked: boolean;
  bookmarked: boolean;
  heat: number;
  demo: boolean;
}

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Comment {
  id: number;
  article_id: number;
  user_id: number;
  author: string;
  text: string;
  created_at: string;
}

export interface TrendingItem {
  article: Article;
  sources: string[];
}

export interface FeedResponse {
  items: Article[];
  next_cursor: string;
}

export interface Status {
  api: {
    articles: number;
    last_run_at: string;
    uptime_s: number;
    feeds: { slug: string; topic: string; source: string; ok: boolean; error: string; item_count: number; last_run_at: string; duration_ms: number }[];
  };
  engine: { up: boolean; documents?: number; last_search_us?: number; uptime_s?: number };
}
