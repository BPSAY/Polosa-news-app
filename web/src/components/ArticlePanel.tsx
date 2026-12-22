import React, { useEffect, useRef, useState } from "react";
import type { Article, Comment } from "../types";
import { api, ApiError } from "../api";
import { topicMeta, relativeTime, fullDate, plural } from "../util";
import SafeImage from "./SafeImage";
import { IconClose, IconHeart, IconBookmark, IconExternal } from "../icons";

interface Props {
  articleId: number;
  requireAuth: (action: () => void) => void;
  viewerId: number | null;
  onClose: () => void;
  onOpenArticle: (id: number) => void;
  onAuthChanged: () => void;
}

export default function ArticlePanel({ articleId, requireAuth, viewerId, onClose, onOpenArticle, onAuthChanged }: Props) {
  const [article, setArticle] = useState<Article | null>(null);
  const [similar, setSimilar] = useState<Article[]>([]);
  const [similarHidden, setSimilarHidden] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [commentErr, setCommentErr] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    setSimilarHidden(false);
    try {
      const a = await api.article(articleId);
      setArticle(a);
      const cs = await api.comments(articleId).catch(() => ({ items: [] as Comment[] }));
      setComments(cs.items);
      try {
        const sim = await api.similar(articleId);
        setSimilar(sim.items);
      } catch (e) {
        setSimilar([]);
        setSimilarHidden(true);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось загрузить статью");
    } finally {
      setLoading(false);
    }
  }, [articleId]);

  useEffect(() => {
    returnFocus.current = document.activeElement;
    load();
    panelRef.current?.focus();
    return () => {
      const el = returnFocus.current as HTMLElement | null;
      if (el && el.focus) el.focus();
    };
  }, [load]);

  const toggleLike = () => {
    if (!article) return;
    requireAuth(async () => {
      const on = !article.liked;
      try {
        const r = await api.like(article.id, on);
        setArticle((prev) => (prev ? { ...prev, liked: r.liked, likes: r.likes } : prev));
      } catch (e) { /* ignore */ }
    });
  };

  const toggleBookmark = () => {
    if (!article) return;
    requireAuth(async () => {
      const on = !article.bookmarked;
      try {
        const r = await api.bookmark(article.id, on);
        setArticle((prev) => (prev ? { ...prev, bookmarked: r.bookmarked } : prev));
        onAuthChanged();
      } catch (e) { /* ignore */ }
    });
  };

  const submitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!article) return;
    const text = commentText.trim();
    if (!text) { setCommentErr("Введите текст комментария"); return; }
    requireAuth(async () => {
      setPosting(true);
      setCommentErr(null);
      try {
        const c = await api.addComment(article.id, text);
        setComments((prev) => [...prev, c]);
        setCommentText("");
        setArticle((prev) => (prev ? { ...prev, comments: prev.comments + 1 } : prev));
      } catch (e) {
        setCommentErr(e instanceof ApiError ? e.message : "Не удалось отправить");
      } finally {
        setPosting(false);
      }
    });
  };

  const meta = article ? topicMeta(article.topic) : null;

  return (
    <>
      <div className="panel-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="article-panel"
        role="dialog"
        aria-modal="true"
        aria-label={article ? article.title : "Статья"}
        ref={panelRef}
        tabIndex={-1}
      >
        <button className="panel-close" onClick={onClose} aria-label="Закрыть"><IconClose /></button>
        {loading && (
          <div className="panel-loading">
            <div className="sk-media" />
            <div className="sk-line w90" /><div className="sk-line w70" />
          </div>
        )}
        {error && (
          <div className="state-error">
            <p className="state-msg">{error}</p>
            <button className="btn-primary" onClick={load}>Повторить</button>
          </div>
        )}
        {article && !loading && (
          <article className="panel-content">
            {article.image_url && (
              <img className="panel-image" src={article.image_url} alt="" referrerPolicy="no-referrer"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
            )}
            {meta && <span className="topic-tag" style={{ background: meta.bg, color: meta.fg }}>{meta.label}</span>}
            <h1 className="panel-title">{article.title}</h1>
            <div className="meta panel-meta">
              <span className="meta-source">{article.source}</span>
              <span className="meta-time">{fullDate(article.published_at)}</span>
            </div>
            {article.summary && <p className="panel-summary">{article.summary}</p>}
            <a className="btn-primary read-source" href={article.url} target="_blank" rel="noopener noreferrer">
              Читать на {article.source} <IconExternal />
            </a>
            <div className="panel-actions">
              <button className={"action" + (article.liked ? " active" : "")} onClick={toggleLike} aria-pressed={article.liked}>
                <IconHeart filled={article.liked} /> <span>{article.likes}</span>
              </button>
              <button className={"action" + (article.bookmarked ? " active" : "")} onClick={toggleBookmark} aria-pressed={article.bookmarked}>
                <IconBookmark filled={article.bookmarked} /> <span>{article.bookmarked ? "В закладках" : "В закладки"}</span>
              </button>
            </div>

            {!similarHidden && similar.length > 0 && (
              <section className="similar">
                <h2 className="section-h">Похожие новости</h2>
                <ul className="similar-list">
                  {similar.map((s) => (
                    <li key={s.id}>
                      <button className="similar-item" onClick={() => onOpenArticle(s.id)}>
                        <span className="trending-reason">{s.source} · {relativeTime(s.published_at)}</span>
                        <span className="similar-headline">{s.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="comments">
              <h2 className="section-h">Комментарии {comments.length > 0 ? "(" + comments.length + ")" : ""}</h2>
              {comments.length === 0 && <p className="muted">Комментариев пока нет.</p>}
              <ul className="comment-list">
                {comments.map((c) => (
                  <li key={c.id} className="comment">
                    <div className="comment-head"><span className="comment-author">{c.author}</span> <span className="comment-time">{relativeTime(c.created_at)}</span></div>
                    <p className="comment-text">{c.text}</p>
                  </li>
                ))}
              </ul>
              <form className="comment-form" onSubmit={submitComment}>
                <textarea
                  className="comment-input"
                  placeholder={viewerId ? "Написать комментарий…" : "Войдите, чтобы оставить комментарий"}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  aria-label="Текст комментария"
                  rows={3}
                />
                {commentErr && <span className="field-error">{commentErr}</span>}
                <button className="btn-primary" type="submit" disabled={posting}>{posting ? "Отправка…" : "Отправить"}</button>
              </form>
            </section>
          </article>
        )}
      </div>
    </>
  );
}
