import React, { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import type { Status } from "../types";
import { IconClose } from "../icons";
import { fullDate } from "../util";

interface Props { onClose: () => void; }

export default function StatusPanel({ onClose }: Props) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = React.useCallback(async () => {
    try {
      const s = await api.status();
      setStatus(s);
      setError(null);
      setUpdated(new Date());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось получить состояние");
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog status-dialog" role="dialog" aria-modal="true" aria-label="Состояние системы" onClick={(e) => e.stopPropagation()}>
        <button className="panel-close" onClick={onClose} aria-label="Закрыть"><IconClose /></button>
        <h2 className="dialog-title">Состояние системы</h2>
        {error && <div className="form-error">{error}</div>}
        {status && (
          <div className="status-grid">
            <section className="status-block">
              <h3>API (Go)</h3>
              <dl>
                <dt>Статей в базе</dt><dd>{status.api.articles}</dd>
                <dt>Последний сбор</dt><dd>{status.api.last_run_at ? fullDate(status.api.last_run_at) : "—"}</dd>
              </dl>
              <h4>Источники</h4>
              <ul className="feed-state">
                {status.api.feeds.map((f) => (
                  <li key={f.slug} className={f.ok ? "ok" : "bad"}>
                    <span className="dot" /> <b>{f.source}</b>
                    <span className="feed-info">{f.ok ? f.item_count + " нов." : "ошибка: " + f.error}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="status-block">
              <h3>Движок (C++)</h3>
              {status.engine.up ? (
                <dl>
                  <dt>Проиндексировано</dt><dd>{status.engine.documents}</dd>
                  <dt>Последний поиск</dt><dd>{status.engine.last_search_us} мкс</dd>
                  <dt>Время работы</dt><dd>{status.engine.uptime_s} с</dd>
                </dl>
              ) : (
                <p className="muted">Движок недоступен. Лента работает, поиск, похожие и тренды — нет.</p>
              )}
            </section>
          </div>
        )}
        {updated && <p className="status-updated">Обновлено: {updated.toLocaleTimeString("ru-RU")}</p>}
      </div>
    </div>
  );
}
