import type { Topic } from "./types";

export interface TopicMeta {
  key: Topic | "all";
  label: string;
  bg: string;
  fg: string;
}

export const TOPICS: TopicMeta[] = [
  { key: "all", label: "Всё", bg: "#EEF1F2", fg: "#14161B" },
  { key: "tech", label: "Технологии", bg: "#2A3BEF", fg: "#FFFFFF" },
  { key: "science", label: "Наука", bg: "#0B6B4C", fg: "#FFFFFF" },
  { key: "world", label: "Мир", bg: "#14161B", fg: "#FFFFFF" },
  { key: "sport", label: "Спорт", bg: "#FF5B22", fg: "#14161B" },
  { key: "culture", label: "Культура", bg: "#F4A6CB", fg: "#14161B" },
];

export function topicMeta(t: Topic | "all"): TopicMeta {
  return TOPICS.find((x) => x.key === t) || TOPICS[0];
}

// Russian plural helper: plural(1, ["источник","источника","источников"])
export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export function sourcesLabel(n: number): string {
  return n + " " + plural(n, ["источник", "источника", "источников"]);
}

// Compact relative time: «5 мин», «3 ч», «2 дн»
export function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "только что";
  if (min < 60) return min + " мин";
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return hrs + " ч";
  const days = Math.floor(hrs / 24);
  if (days < 30) return days + " дн";
  const months = Math.floor(days / 30);
  if (months < 12) return months + " мес";
  return Math.floor(months / 12) + " г";
}

export function fullDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const months = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return d.getDate() + " " + months[d.getMonth()] + ", " + hh + ":" + mm;
}
