import React, { useMemo, useState } from "react";
import type { Article } from "../types";
import { topicMeta, relativeTime } from "../util";
import SafeImage from "./SafeImage";

interface Props {
  article: Article;
  singleTopic?: boolean;
  onOpen: (a: Article) => void;
}

export default function Card({ article, singleTopic, onOpen }: Props) {
  const meta = topicMeta(article.topic);
  const [noPic, setNoPic] = useState(!article.image_url);
  const long = article.title.length > 90;
  const cls = "card-title" + (noPic ? " nopic" : "") + (long ? " long" : "");

  return (
    <article className="card" onClick={() => onOpen(article)}>
      <button className="card-hit" aria-label={article.title}></button>
      {!noPic && (
        <div className="card-media">
          <SafeImage src={article.image_url} alt="" ratio="3 / 2" onError={() => setNoPic(true)} />
        </div>
      )}
      <div className="card-body">
        {!singleTopic && (
          <span className="topic-tag" style={{ background: meta.bg, color: meta.fg }}>{meta.label}</span>
        )}
        <h3 className={cls}>
          <button className="headline-link" onClick={() => onOpen(article)}>{article.title}</button>
        </h3>
        {noPic && article.summary && (
          <p className="card-summary">{article.summary}</p>
        )}
        <div className="meta">
          <span className="meta-source">{article.source}</span>
          <span className="meta-time">{relativeTime(article.published_at)}</span>
        </div>
      </div>
    </article>
  );
}
