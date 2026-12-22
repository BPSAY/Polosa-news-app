import React from "react";
import type { Article, TrendingItem } from "../types";
import Band from "./Band";
import Trending from "./Trending";
import { BandSkeleton } from "./Skeleton";

interface Props {
  articles: Article[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  singleTopic: boolean;
  trending: TrendingItem[];
  trendingLoading: boolean;
  onOpen: (a: Article) => void;
  onLoadMore: () => void;
  onRetry: () => void;
  searchMode: boolean;
}

export default function Feed(props: Props) {
  const { articles, loading, loadingMore, error, hasMore, singleTopic, trending, trendingLoading, onOpen, onLoadMore, onRetry, searchMode } = props;

  if (loading) {
    return (
      <div className="feed">
        <BandSkeleton />
      </div>
    );
  }
  if (error) {
    return (
      <div className="feed state-error">
        <p className="state-msg">{error}</p>
        <button className="btn-primary" onClick={onRetry}>Повторить</button>
      </div>
    );
  }
  if (articles.length === 0) {
    return (
      <div className="feed state-empty">
        <p className="state-msg">{searchMode ? "Ничего не найдено. Попробуйте другой запрос." : "Новостей пока нет."}</p>
      </div>
    );
  }

  // Group into bands of five consecutive articles.
  const bands: Article[][] = [];
  for (let i = 0; i < articles.length; i += 5) bands.push(articles.slice(i, i + 5));

  const showTrending = !searchMode && !singleTopic;

  return (
    <div className="feed">
      {bands.map((band, i) => (
        <React.Fragment key={band[0].id}>
          <Band articles={band} index={i} singleTopic={singleTopic} onOpen={onOpen} />
          {i === 0 && showTrending && <Trending items={trending} loading={trendingLoading} onOpen={onOpen} />}
        </React.Fragment>
      ))}
      {!searchMode && (
        <div className="load-more-wrap">
          {hasMore ? (
            <button className="btn-outline load-more" onClick={onLoadMore} disabled={loadingMore}>
              {loadingMore ? "Загрузка…" : "Показать ещё"}
            </button>
          ) : (
            <p className="end-note">Это все новости</p>
          )}
        </div>
      )}
    </div>
  );
}
