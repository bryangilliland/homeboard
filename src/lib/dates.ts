import { MONTHS, WEEKDAYS } from "./defaults";

export function pad(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

export function iso(y: number, m: number, d: number): string {
  return y + "-" + pad(m + 1) + "-" + pad(d);
}

export function todayIso(now = new Date()): string {
  return iso(now.getFullYear(), now.getMonth(), now.getDate());
}

export function monthCells(year: number, month: number): { date: string; day: number; inMonth: boolean }[] {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const prevDays = new Date(year, month, 0).getDate();
  const cells: { date: string; day: number; inMonth: boolean }[] = [];
  for (let i = 0; i < first; i++) {
    const d = prevDays - first + 1 + i;
    const pm = month === 0 ? 11 : month - 1;
    const py = month === 0 ? year - 1 : year;
    cells.push({ date: iso(py, pm, d), day: d, inMonth: false });
  }
  for (let d = 1; d <= days; d++) cells.push({ date: iso(year, month, d), day: d, inMonth: true });
  let next = 1;
  while (cells.length % 7 !== 0) {
    const nm = month === 11 ? 0 : month + 1;
    const ny = month === 11 ? year + 1 : year;
    cells.push({ date: iso(ny, nm, next), day: next, inMonth: false });
    next += 1;
  }
  return cells;
}

export function prettyDate(date: string): string {
  const [y, m, d] = date.split("-").map((x) => Number(x));
  const dt = new Date(y, m - 1, d);
  return WEEKDAYS[dt.getDay()] + ", " + MONTHS[m - 1] + " " + d + ", " + y;
}

export function formatClock(now = new Date()): string {
  let h = now.getHours();
  const m = now.getMinutes();
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return h + ":" + pad(m) + " " + ap;
}

export function formatLongDate(now = new Date()): string {
  return WEEKDAYS[now.getDay()] + ", " + MONTHS[now.getMonth()] + " " + now.getDate() + ", " + now.getFullYear();
}

export function compass(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

export function wmoLabel(code: number): string {
  if (code === 0) return "Clear";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorms";
  return "Fair";
}

export function hourLabel(hour: number): string {
  const h = ((hour + 11) % 12) + 1;
  return h + (hour >= 12 ? "p" : "a");
}
