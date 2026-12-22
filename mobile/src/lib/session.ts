import { Platform } from "react-native";
import { DEFAULT_API_URL, normalizeUrl } from "./config";

// In-memory session cache so request headers can be built synchronously.
export const session = {
  token: null as string | null,
  base: DEFAULT_API_URL,
  loaded: false,
};

const isWeb = Platform.OS === "web";

// SecureStore on the phone; localStorage on the web (browser tests).
let SecureStore: any = null;
if (!isWeb) {
  try { SecureStore = require("expo-secure-store"); } catch { SecureStore = null; }
}

const TOKEN_KEY = "polosa_token";
const URL_KEY = "polosa_api_url";

async function getItem(key: string): Promise<string | null> {
  try {
    if (isWeb) return window.localStorage.getItem(key);
    if (SecureStore) return await SecureStore.getItemAsync(key);
  } catch { /* ignore */ }
  return null;
}
async function setItem(key: string, value: string): Promise<void> {
  try {
    if (isWeb) { window.localStorage.setItem(key, value); return; }
    if (SecureStore) { await SecureStore.setItemAsync(key, value); }
  } catch { /* ignore */ }
}
async function delItem(key: string): Promise<void> {
  try {
    if (isWeb) { window.localStorage.removeItem(key); return; }
    if (SecureStore) { await SecureStore.deleteItemAsync(key); }
  } catch { /* ignore */ }
}

export async function loadSession(): Promise<void> {
  const [tok, url] = await Promise.all([getItem(TOKEN_KEY), getItem(URL_KEY)]);
  session.token = tok || null;
  session.base = url ? normalizeUrl(url) : DEFAULT_API_URL;
  session.loaded = true;
}

export async function saveToken(token: string | null): Promise<void> {
  session.token = token;
  if (token) await setItem(TOKEN_KEY, token);
  else await delItem(TOKEN_KEY);
}

export async function saveApiUrl(url: string): Promise<string> {
  const norm = normalizeUrl(url);
  session.base = norm;
  await setItem(URL_KEY, norm);
  return norm;
}
