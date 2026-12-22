import React, { useRef, useState } from "react";
import { IconSearch } from "../icons";
import type { User } from "../types";

interface Props {
  user: User | null;
  searchValue: string;
  onSearch: (q: string) => void;
  onLogo: () => void;
  onBookmarks: () => void;
  onLogin: () => void;
  onLogout: () => void;
}

export default function Header({ user, searchValue, onSearch, onLogo, onBookmarks, onLogin, onLogout }: Props) {
  const [q, setQ] = useState(searchValue);
  const inputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => { setQ(searchValue); }, [searchValue]);

  return (
    <header className="site-header">
      <div className="header-inner">
        <button className="logo" onClick={onLogo} aria-label="Полоса — на главную">Полоса</button>
        <form
          className="search-form"
          role="search"
          onSubmit={(e) => { e.preventDefault(); onSearch(q.trim()); }}
        >
          <input
            ref={inputRef}
            type="search"
            className="search-input"
            placeholder="Поиск по новостям"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Поиск по новостям"
          />
          <button type="submit" className="search-btn" aria-label="Найти"><IconSearch /></button>
        </form>
        <nav className="header-nav">
          <button className="nav-link" onClick={onBookmarks}>Закладки</button>
          {user ? (
            <div className="user-box">
              <span className="user-name" title={user.email}>{user.name}</span>
              <button className="nav-link" onClick={onLogout}>Выйти</button>
            </div>
          ) : (
            <button className="btn-primary nav-login" onClick={onLogin}>Войти</button>
          )}
        </nav>
      </div>
    </header>
  );
}
