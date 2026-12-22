import React, { useCallback, useEffect, useRef, useState } from "react";
import Header from "./components/Header";
import TopicStrip from "./components/TopicStrip";
import Feed from "./components/Feed";
import Footer from "./components/Footer";
import ArticlePanel from "./components/ArticlePanel";
import AuthDialog from "./components/AuthDialog";
import StatusPanel from "./components/StatusPanel";
import { api, ApiError, getToken, setToken } from "./api";
import type { Article, TrendingItem, User } from "./types";
import { plural } from "./util";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const pendingRef = useRef<null | (() => void)>(null);

  const [params, setParams] = useState<URLSearchParams>(() => new URLSearchParams(window.location.search));
  useEffect(() => {
    const onPop = () => setParams(new URLSearchParams(window.location.search));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const topic = params.get("topic") || "";
  const q = params.get("q") || "";
  const articleRaw = params.get("article");
  const articleId = articleRaw ? parseInt(articleRaw, 10) : null;
  const view = params.get("view") || "";
  const mode: "feed" | "search" | "bookmarks" = q ? "search" : view === "bookmarks" ? "bookmarks" : "feed";

  const navigate = useCallback((mut: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams(window.location.search);
    mut(p);
    const url = window.location.pathname + (p.toString() ? "?" + p.toString() : "");
    window.history.pushState({}, "", url);
    setParams(p);
  }, []);

  // ---- content loading ----
  const [items, setItems] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const reqRef = useRef(0);

  const [trending, setTrending] = useState<TrendingItem[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);

  const reload = useCallback(async () => {
    const my = ++reqRef.current;
    setLoading(true); setError(null); setItems([]); setCursor(""); setHasMore(false);
    try {
      if (mode === "search") {
        const r = await api.search(q, topic);
        if (my !== reqRef.current) return;
        setItems(r.items);
      } else if (mode === "bookmarks") {
        if (!getToken()) { setLoading(false); setItems([]); return; }
        const r = await api.bookmarks();
        if (my !== reqRef.current) return;
        setItems(r.items);
      } else {
        const r = await api.feed(topic, "");
        if (my !== reqRef.current) return;
        setItems(r.items); setCursor(r.next_cursor); setHasMore(!!r.next_cursor);
      }
    } catch (e) {
      if (my !== reqRef.current) return;
      if (e instanceof ApiError && e.code === "engine_unavailable") {
        setError("Поиск временно недоступен. Лента работает как обычно.");
      } else {
        setError(e instanceof ApiError ? e.message : "Не удалось загрузить данные");
      }
    } finally {
      if (my === reqRef.current) setLoading(false);
    }
  }, [mode, topic, q, user]);

  useEffect(() => { reload(); }, [reload]);

  const loadTrending = useCallback(async () => {
    setTrendingLoading(true);
    try {
      const r = await api.trending();
      setTrending(r.items);
    } catch {
      setTrending([]);
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  useEffect(() => { loadTrending(); }, [loadTrending, user]);

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const r = await api.feed(topic, cursor);
      setItems((prev) => [...prev, ...r.items]);
      setCursor(r.next_cursor); setHasMore(!!r.next_cursor);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось загрузить ещё");
    } finally {
      setLoadingMore(false);
    }
  };

  // ---- auth ----
  const refreshMe = useCallback(async () => {
    if (!getToken()) { setUser(null); return; }
    try { setUser(await api.me()); } catch { setUser(null); setToken(null); }
  }, []);

  useEffect(() => { refreshMe(); }, [refreshMe]);

  const requireAuth = (action: () => void) => {
    if (user) { action(); return; }
    pendingRef.current = action;
    setAuthOpen(true);
  };

  const onAuthSuccess = async (u: User) => {
    setUser(u);
    setAuthOpen(false);
    const action = pendingRef.current;
    pendingRef.current = null;
    await reload();
    if (action) setTimeout(action, 50);
  };

  const logout = async () => {
    try { await api.logout(); } catch { /* ignore */ }
    setToken(null);
    setUser(null);
    navigate((p) => { p.delete("view"); });
  };

  // ---- navigation helpers ----
  const selectTopic = (t: string) => navigate((p) => { if (t === "all") p.delete("topic"); else p.set("topic", t); p.delete("q"); p.delete("view"); });
  const doSearch = (term: string) => navigate((p) => { if (term) p.set("q", term); else p.delete("q"); p.delete("view"); });
  const openArticle = (a: Article | number) => { const id = typeof a === "number" ? a : a.id; navigate((p) => p.set("article", String(id))); };
  const closeArticle = () => navigate((p) => p.delete("article"));
  const goHome = () => navigate((p) => { p.delete("q"); p.delete("topic"); p.delete("view"); p.delete("article"); });
  const goBookmarks = () => {
    if (!user) { requireAuth(() => navigate((p) => { p.delete("q"); p.delete("topic"); p.set("view", "bookmarks"); })); return; }
    navigate((p) => { p.delete("q"); p.delete("topic"); p.set("view", "bookmarks"); });
  };

  // Esc closes the article panel (dialogs handle their own Esc).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && articleId && !authOpen && !statusOpen) closeArticle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [articleId, authOpen, statusOpen]);

  const hasDemo = items.some((a) => a.demo);
  const showFeed = !(mode === "bookmarks" && !user);
  const singleTopic = !!topic && mode === "feed";

  return (
    <div className="app">
      <Header
        user={user}
        searchValue={q}
        onSearch={doSearch}
        onLogo={goHome}
        onBookmarks={goBookmarks}
        onLogin={() => setAuthOpen(true)}
        onLogout={logout}
      />
      <div className="sticky-top">
        <TopicStrip active={topic || "all"} onSelect={selectTopic} />
      </div>

      <main className="main">
        {q && (
          <div className="view-head">
            <h1 className="view-title">Поиск: «{q}»</h1>
            <button className="link-btn" onClick={() => doSearch("")}>Сбросить</button>
          </div>
        )}
        {mode === "bookmarks" && (
          <div className="view-head"><h1 className="view-title">Закладки</h1></div>
        )}
        {hasDemo && (
          <div className="demo-notice">Нет связи с источниками, показаны демо-новости</div>
        )}

        {showFeed ? (
          <Feed
            articles={items}
            loading={loading}
            loadingMore={loadingMore}
            error={error}
            hasMore={hasMore}
            singleTopic={singleTopic}
            trending={trending}
            trendingLoading={trendingLoading}
            onOpen={openArticle}
            onLoadMore={loadMore}
            onRetry={reload}
            searchMode={mode === "search"}
          />
        ) : (
          <div className="state-empty">
            <p className="state-msg">Войдите, чтобы увидеть закладки.</p>
            <button className="btn-primary" onClick={() => setAuthOpen(true)}>Войти</button>
          </div>
        )}
      </main>

      <Footer onStatus={() => setStatusOpen(true)} />

      {articleId !== null && (
        <ArticlePanel
          articleId={articleId}
          requireAuth={requireAuth}
          viewerId={user ? user.id : null}
          onClose={closeArticle}
          onOpenArticle={(id) => openArticle(id)}
          onAuthChanged={reload}
        />
      )}

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={onAuthSuccess} />
      {statusOpen && <StatusPanel onClose={() => setStatusOpen(false)} />}
    </div>
  );
}
