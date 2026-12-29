export const STORAGE_KEYS = {
  layout: "homeboard.layout",
  barHidden: "homeboard.barHidden",
  bg: "homeboard.bg",
  calendarUrl: "homeboard.calendarUrl",
  calendars: "homeboard.calendars",
  localEvents: "homeboard.localEvents",
  albumUrl: "homeboard.albumUrl",
  location: "homeboard.location",
  youtube: "homeboard.youtube",
  spotify: "homeboard.spotify",
  mediaFace: "homeboard.mediaFace",
  tvChannel: "homeboard.tvChannel",
  keepAwake: "homeboard.keepAwake",
  topic: "homeboard.topic",
} as const;

export function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function readString(key: string, fallback = ""): string {
  if (typeof window === "undefined") return fallback;
  return window.localStorage.getItem(key) ?? fallback;
}

export function writeString(key: string, value: string): void {
  if (typeof window === "undefined") return;
  if (value) window.localStorage.setItem(key, value);
  else window.localStorage.removeItem(key);
}
