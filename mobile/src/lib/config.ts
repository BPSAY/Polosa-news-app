import Constants from "expo-constants";

// The default server address is baked in at build time from EXPO_PUBLIC_API_URL.
// On a phone `localhost` is the phone itself, so this must be the PC LAN address.
const buildDefault = (process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");

export const DEFAULT_API_URL = buildDefault;

// The Go API always listens on 8080. If the user types a bare IP/host without a
// port (e.g. "192.168.1.110"), default the port to 8080 so requests do not go to
// port 80 and fail with "Нет связи с сервером".
export const DEFAULT_PORT = "8080";

export function normalizeUrl(u: string): string {
  let s = (u || "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "http://" + s;
  s = s.replace(/\/+$/, "");
  // Parse scheme://host[:port][/rest] without relying on the URL polyfill (Hermes-safe).
  const m = s.match(/^(https?:\/\/)([^\/:]+)(:\d+)?(\/.*)?$/i);
  if (!m) return s;
  const scheme = m[1];
  const host = m[2];
  const port = m[3];
  const rest = m[4] || "";
  return scheme + host + (port ? port : ":" + DEFAULT_PORT) + rest;
}

export function appVersion(): string {
  try { return (Constants.expoConfig?.version as string) || "1.0.0"; } catch { return "1.0.0"; }
}
