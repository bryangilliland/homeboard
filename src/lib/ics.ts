import type { CalEvent, Category } from "./types";
import { pad } from "./dates";

interface RawEvent {
  uid: string;
  summary: string;
  location: string;
  start: Date;
  allDay: boolean;
  rrule: string | null;
  exdates: Set<string>;
}

function unfold(ics: string): string[] {
  const raw = ics.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const lines: string[] = [];
  for (const line of raw) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && lines.length) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function parseIcsDate(value: string, params: string): { date: Date; allDay: boolean } | null {
  const allDay = /VALUE=DATE(?!-TIME)/i.test(params) || /^\d{8}$/.test(value);
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  if (allDay || !m[4]) {
    return { date: new Date(y, mo, d, 0, 0, 0), allDay: true };
  }
  const hh = Number(m[4]);
  const mm = Number(m[5]);
  const ss = Number(m[6] || 0);
  if (m[7] === "Z") {
    return { date: new Date(Date.UTC(y, mo, d, hh, mm, ss)), allDay: false };
  }
  return { date: new Date(y, mo, d, hh, mm, ss), allDay: false };
}

function localIso(date: Date): string {
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

function localTime(date: Date, allDay: boolean): string {
  if (allDay) return "All day";
  let h = date.getHours();
  const m = date.getMinutes();
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return h + ":" + pad(m) + " " + ap;
}

function guessCategory(title: string): Category {
  const t = title.toLowerCase();
  if (/(market|trade|open|portfolio|options|stock)/.test(t)) return "Trading";
  if (/(dentist|doctor|grocery|pickup|errand|pharmacy)/.test(t)) return "Errand";
  if (/(dinner|family|birthday|brunch|party|school)/.test(t)) return "Family";
  return "Home";
}

function parseRrule(rrule: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of rrule.split(";")) {
    const [k, v] = part.split("=");
    if (k && v) out[k.toUpperCase()] = v;
  }
  return out;
}

const WEEKDAY_INDEX: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function expandEvent(ev: RawEvent, rangeStart: Date, rangeEnd: Date): Date[] {
  if (!ev.rrule) {
    return ev.start >= rangeStart && ev.start <= rangeEnd ? [ev.start] : [];
  }
  const rule = parseRrule(ev.rrule);
  const freq = (rule.FREQ || "").toUpperCase();
  const interval = Math.max(1, Number(rule.INTERVAL || 1));
  const count = rule.COUNT ? Number(rule.COUNT) : Infinity;
  let until = rangeEnd;
  if (rule.UNTIL) {
    const parsed = parseIcsDate(rule.UNTIL, "");
    if (parsed) until = parsed.date < until ? parsed.date : until;
  }
  const byday = rule.BYDAY ? rule.BYDAY.split(",").map((d) => WEEKDAY_INDEX[d.replace(/^-?\d+/, "")] ?? -1).filter((n) => n >= 0) : [];
  const dates: Date[] = [];
  let emitted = 0;
  const cursor = new Date(ev.start);
  const hardStop = new Date(rangeEnd.getTime() + 2 * 86400000);
  let guard = 0;
  while (cursor <= until && cursor <= hardStop && emitted < count && guard < 800) {
    guard += 1;
    const iso = localIso(cursor);
    const inRange = cursor >= rangeStart && cursor <= rangeEnd;
    const weekdayOk = !byday.length || byday.includes(cursor.getDay());
    if (weekdayOk && !ev.exdates.has(iso)) {
      emitted += 1;
      if (inRange) dates.push(new Date(cursor));
    }
    if (freq === "DAILY") cursor.setDate(cursor.getDate() + interval);
    else if (freq === "WEEKLY") {
      if (byday.length) cursor.setDate(cursor.getDate() + 1);
      else cursor.setDate(cursor.getDate() + 7 * interval);
    } else if (freq === "MONTHLY") cursor.setMonth(cursor.getMonth() + interval);
    else if (freq === "YEARLY") cursor.setFullYear(cursor.getFullYear() + interval);
    else break;
  }
  return dates;
}

export function parseIcs(ics: string, rangeStart: Date, rangeEnd: Date): CalEvent[] {
  const lines = unfold(ics);
  const events: RawEvent[] = [];
  let current: Partial<RawEvent> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      current = { uid: "", summary: "Busy", location: "", rrule: null, exdates: new Set(), allDay: false };
      continue;
    }
    if (line === "END:VEVENT") {
      if (current?.start) {
        events.push({
          uid: current.uid || "evt-" + events.length,
          summary: current.summary || "Busy",
          location: current.location || "",
          start: current.start,
          allDay: Boolean(current.allDay),
          rrule: current.rrule ?? null,
          exdates: current.exdates ?? new Set(),
        });
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const left = line.slice(0, idx);
    const value = line.slice(idx + 1).replace(/\\n/g, " ").replace(/\\,/g, ",").trim();
    const [name, ...paramParts] = left.split(";");
    const params = paramParts.join(";");
    const key = name.toUpperCase();
    if (key === "UID") current.uid = value;
    else if (key === "SUMMARY") current.summary = value;
    else if (key === "LOCATION") current.location = value;
    else if (key === "DTSTART") {
      const parsed = parseIcsDate(value, params);
      if (parsed) {
        current.start = parsed.date;
        current.allDay = parsed.allDay;
      }
    } else if (key === "RRULE") current.rrule = value;
    else if (key === "EXDATE") {
      const parsed = parseIcsDate(value.split(",")[0], params);
      if (parsed) current.exdates = (current.exdates ?? new Set()).add(localIso(parsed.date));
    }
  }

  const out: CalEvent[] = [];
  for (const ev of events) {
    const dates = expandEvent(ev, rangeStart, rangeEnd);
    dates.forEach((date, i) => {
      out.push({
        id: "feed-" + ev.uid + "-" + localIso(date) + "-" + i,
        date: localIso(date),
        time: localTime(date, ev.allDay),
        title: ev.summary,
        category: guessCategory(ev.summary),
        place: ev.location,
        source: "feed",
      });
    });
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export function calendarLabel(url: string): string {
  const v = url.toLowerCase();
  if (v.includes("google")) return "Google · Calendar";
  if (v.includes("outlook") || v.includes("office") || v.includes("live.com")) return "Outlook · Calendar";
  if (v.includes("icloud") || v.includes("apple")) return "iCloud · Calendar";
  return "Calendar feed";
}
