import Constants from "expo-constants";

// The default server address is baked in at build time from EXPO_PUBLIC_API_URL.
// On a phone `localhost` is the phone itself, so this must be the PC LAN address.
const buildDefault = (process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");

// dev-machine hosts that only make sense in an emulator / browser
export const DEFAULT_API_URL = buildDefault;

export function normalizeUrl(u: string): string {
  let s = (u || "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "http://" + s;
  return s.replace(/\/+$/, "");
}

export function appVersion(): string {
  try { return (Constants.expoConfig?.version as string) || "1.0.0"; } catch { return "1.0.0"; }
}
