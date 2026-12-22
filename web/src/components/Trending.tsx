import React from "react";
import type { TrendingItem } from "../types";
import { topicMeta, sourcesLabel, relativeTime, plural } from "../util";

function reason(item: TrendingItem): string {
  const a = item.article;
  if (item.sources && item.sources.length > 1) return sourcesLabel(item.sources.length);
  if (a.likes > 0) return a.likes + " " + plural(a.likes, ["лайк", "лайка", "лайков"]);
  if (a.comments > 0) return a.comments + " " + plural(a.comments, ["комментарий", "комментария", "комментариев"]);
  return relativeTime(a.published_at);
}

interface Props {
  items: TrendingItem[];
  loading: boolean;
  onOpen: (article: any) => void;
}

export default function Trending({ items, loading, onOpen }: Props) {
  if (!loading && items.length === 0) return null;
  return (
    <section className="trending" aria-label="В тренде">
      <h2 className="trending-title">В тренде</h2>
      <div className="trending-row">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div className="trending-item skeleton" key={i}><div className="sk-line w60" /><div className="sk-line w90" /><div className="sk-line w40" /></div>
            ))
          : items.map((it) => {
              const meta = topicMeta(it.article.topic);
              return (
                <button className="trending-item" key={it.article.id} onClick={() => onOpen(it.article)}>
                  <span className="topic-tag" style={{ background: meta.bg, color: meta.fg }}>{meta.label}</span>
                  <span className="trending-headline">{it.article.title}</span>
                  <span className="trending-reason">{reason(it)}</span>
                </button>
              );
            })}
      </div>
    </section>
  );
}
