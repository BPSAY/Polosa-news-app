import React, { useEffect, useRef, useState } from "react";
import { api, ApiError, setToken } from "../api";
import type { User } from "../types";
import { IconClose } from "../icons";

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
}

export default function AuthDialog({ open, onClose, onSuccess }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement;
      setFields({}); setGeneral(null);
      setTimeout(() => emailRef.current?.focus(), 30);
    } else {
      const el = returnFocus.current as HTMLElement | null;
      if (el && el.focus) setTimeout(() => el.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setFields({}); setGeneral(null);
    try {
      const res = mode === "login" ? await api.login(email, password) : await api.register(name, email, password);
      setToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setFields(err.fields);
        else setGeneral(err.message);
      } else {
        setGeneral("Не удалось выполнить запрос");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={mode === "login" ? "Вход" : "Регистрация"}
        ref={dialogRef} onClick={(e) => e.stopPropagation()}>
        <button className="panel-close" onClick={onClose} aria-label="Закрыть"><IconClose /></button>
        <h2 className="dialog-title">{mode === "login" ? "Вход" : "Регистрация"}</h2>
        <form className="auth-form" onSubmit={submit} noValidate>
          {mode === "register" && (
            <label className="field">
              <span>Имя</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              {fields.name && <span className="field-error">{fields.name}</span>}
            </label>
          )}
          <label className="field">
            <span>E-mail</span>
            <input ref={emailRef} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            {fields.email && <span className="field-error">{fields.email}</span>}
          </label>
          <label className="field">
            <span>Пароль</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {fields.password && <span className="field-error">{fields.password}</span>}
          </label>
          {general && <div className="form-error">{general}</div>}
          <button className="btn-primary dialog-submit" type="submit" disabled={busy}>
            {busy ? "Подождите…" : mode === "login" ? "Войти" : "Зарегистрироваться"}
          </button>
        </form>
        <p className="dialog-switch">
          {mode === "login" ? "Нет аккаунта?" : "Уже есть аккаунт?"}{" "}
          <button className="link-btn" onClick={() => { setMode(mode === "login" ? "register" : "login"); setFields({}); setGeneral(null); }}>
            {mode === "login" ? "Зарегистрироваться" : "Войти"}
          </button>
        </p>
      </div>
    </div>
  );
}
