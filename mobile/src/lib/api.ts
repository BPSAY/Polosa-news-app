import { session } from "./session";
import type { Article, Comment, FeedResponse, Status, TrendingItem, User } from "./types";

export class ApiError extends Error {
  status: number; code: string; fields?: Record<string, string>;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message); this.status = status; this.code = code; this.fields = fields;
  }
}

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers as Record<string, string>) };
  if (session.token) headers["Authorization"] = "Bearer " + session.token;
  if (opts.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  let resp: Response;
  try {
    resp = await fetch(session.base + "/api/v1" + path, { ...opts, headers });
  } catch (e) {
    throw new ApiError(0, "network", "Нет связи с сервером. Проверьте адрес в профиле.");
  }
  if (resp.status === 204) return undefined as T;
  const text = await resp.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!resp.ok) {
    const err = data && data.error ? data.error : {};
    throw new ApiError(resp.status, err.code || "error", err.message || "Ошибка запроса", err.fields);
  }
  return data as T;
}

export const api = {
  health: () => request<any>("/status"),
  feed: (topic: string, cursor: string) => {
    const p = new URLSearchParams();
    if (topic) p.set("topic", topic);
    if (cursor) p.set("cursor", cursor);
    return request<FeedResponse>("/articles?" + p.toString());
  },
  article: (id: number) => request<Article>("/articles/" + id),
  similar: (id: number) => request<{ items: Article[] }>("/articles/" + id + "/similar"),
  search: (q: string, topic: string) => {
    const p = new URLSearchParams(); p.set("q", q); if (topic) p.set("topic", topic);
    return request<{ items: Article[]; total: number }>("/search?" + p.toString());
  },
  trending: () => request<{ items: TrendingItem[] }>("/trending"),
  register: (name: string, email: string, password: string) => request<{ token: string; user: User }>("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) }),
  login: (email: string, password: string) => request<{ token: string; user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  me: () => request<User>("/me"),
  bookmarks: () => request<{ items: Article[] }>("/me/bookmarks"),
  like: (id: number, on: boolean) => request<{ liked: boolean; likes: number }>("/articles/" + id + "/like", { method: on ? "PUT" : "DELETE" }),
  bookmark: (id: number, on: boolean) => request<{ bookmarked: boolean }>("/articles/" + id + "/bookmark", { method: on ? "PUT" : "DELETE" }),
  comments: (id: number) => request<{ items: Comment[] }>("/articles/" + id + "/comments"),
  addComment: (id: number, text: string) => request<Comment>("/articles/" + id + "/comments", { method: "POST", body: JSON.stringify({ text }) }),
  status: () => request<Status>("/status"),
  checkServer: async (base: string): Promise<boolean> => {
    try {
      const r = await fetch(base.replace(/\/+$/, "") + "/api/v1/status", { method: "GET" });
      return r.ok;
    } catch { return false; }
  },
};
