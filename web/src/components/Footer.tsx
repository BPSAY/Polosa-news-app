import React from "react";

export default function Footer({ onStatus }: { onStatus: () => void }) {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <span className="footer-brand">Полоса</span>
        <span className="footer-note">Новости в пяти темах. Переходим на оригинал за полным текстом.</span>
        <button className="footer-link" onClick={onStatus}>Состояние системы</button>
      </div>
    </footer>
  );
}
