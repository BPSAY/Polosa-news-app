import React from "react";

export function IconSearch(p: { size?: number }) {
  const s = p.size || 20;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <line x1="16.5" y1="16.5" x2="21" y2="21" />
    </svg>
  );
}

export function IconHeart(p: { size?: number; filled?: boolean }) {
  const s = p.size || 20;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill={p.filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-7.5-4.8-10-9.2C.6 8.4 2 5 5.2 5c1.9 0 3.2 1 3.8 2.1C9.6 6 10.9 5 12.8 5 16 5 17.4 8.4 16 11.8 13.5 16.2 12 21 12 21z" transform="translate(0,0)" />
    </svg>
  );
}

export function IconBookmark(p: { size?: number; filled?: boolean }) {
  const s = p.size || 20;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill={p.filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
    </svg>
  );
}

export function IconClose(p: { size?: number }) {
  const s = p.size || 24;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <line x1="5" y1="5" x2="19" y2="19" />
      <line x1="19" y1="5" x2="5" y2="19" />
    </svg>
  );
}

export function IconExternal(p: { size?: number }) {
  const s = p.size || 18;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M14 4h6v6" />
      <path d="M20 4L10 14" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}
