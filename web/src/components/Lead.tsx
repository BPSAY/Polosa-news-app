import React, { useState } from "react";
import type { Article } from "../types";
import { topicMeta, relativeTime } from "../util";
import SafeImage from "./SafeImage";

interface Props {
  article: Article;
  singleTopic?: boolean;
  onOpen: (a: Article) => void;
}

export default function Lead({ article, singleTopic, onOpen }: Props) {
  const meta = topicMeta(article.topic);
  const [noPic, setNoPic] = useState(!article.image_url);
  const long = article.title.length > 90;
  const cls = "lead-title" + (noPic ? " nopic" : "") + (long ? " long" : "");

  return (
    <article className="lead" style={{ background: meta.bg, color: meta.fg }}>
      <button className="lead-hit" aria-label={article.title}></button>
      {!noPic && (
        <div className="lead-media">
          <SafeImage src={article.image_url} alt="" ratio="16 / 9" onError={() => setNoPic(true)} />
        </div>
      )}
      <div className={"lead-body" + (noPic ? " nopic" : "")}>
        {!singleTopic && <span className="lead-topic">{meta.label}</span>}
        <h2 className={cls}>
          <button className="headline-link" onClick={() => onOpen(article)}>{article.title}</button>
        </h2>
        {article.summary && <p className="lead-summary">{article.summary}</p>}
        <div className="meta lead-meta">
          <span className="meta-source">{article.source}</span>
          <span className="meta-time">{relativeTime(article.published_at)}</span>
        </div>
      </div>
    </article>
  );
}
