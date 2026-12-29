"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import WeatherCard from "@/components/WeatherCard";
import { CALENDAR_COLORS, CAT_COLOR, DEFAULT_LOCATION, DEFAULT_PHOTOS, MONTHS, SAMPLE_HEADLINES, US_HOLIDAYS_URL, WEEKDAYS, YOUTUBE_PRESETS, sampleEvents } from "@/lib/defaults";
import { formatClock, formatLongDate, monthCells, prettyDate, todayIso } from "@/lib/dates";
import { calendarLabel, parseIcs } from "@/lib/ics";
import { STORAGE_KEYS, readJson, readString, writeJson, writeString } from "@/lib/storage";
import { DEFAULT_BG, SWATCHES, makeTheme, normalizeHex } from "@/lib/theme";
import { fallbackWeather } from "@/lib/weather";
import { embedUrl, parseYoutubeInput } from "@/lib/youtube";
import { DEFAULT_SPOTIFY_URL, SPOTIFY_PRESETS, parseSpotifyLink } from "@/lib/spotify";
import type { CalEvent, Category, ConnectedCalendar, Headline, LayoutId, LocationSetting, Photo, Theme, Topic, WeatherPayload } from "@/lib/types";

interface YoutubeSetting {
  presetId: string;
  custom: string;
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.style.setProperty("--bg", theme.bg);
  root.style.setProperty("--ink", theme.ink);
  root.style.setProperty("--muted", theme.muted);
  root.style.setProperty("--surface", theme.surface);
  root.style.setProperty("--surface-strong", theme.surfaceStrong);
  root.style.setProperty("--line", theme.line);
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--accent-ink", theme.accentInk);
  root.style.setProperty("--chip", theme.chip);
  root.style.setProperty("--circle", theme.circle);
  root.style.setProperty("--circle-ink", theme.circleInk);
}

function Btn({
  children,
  active,
  onClick,
  label,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  label?: string;
}) {
  return (
    <button type="button" className={"hb-btn" + (active ? " active" : "")} onClick={onClick} aria-label={label}>
      {children}
    </button>
  );
}

export default function HomeBoard() {
  const now = new Date();
  const [layout, setLayout] = useState<LayoutId>("calendar");
  const [barHidden, setBarHidden] = useState(false);
  const [bg, setBg] = useState(DEFAULT_BG);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [today, setToday] = useState(todayIso(now));
  const [clock, setClock] = useState(formatClock(now));
  const [longDate, setLongDate] = useState(formatLongDate(now));
  const [calendars, setCalendars] = useState<ConnectedCalendar[]>([]);
  const [calNameDraft, setCalNameDraft] = useState("");
  const [feedEvents, setFeedEvents] = useState<CalEvent[]>([]);
  const [feedTick, setFeedTick] = useState(0);
  const [feedStatus, setFeedStatus] = useState<Record<string, { state: "loading" | "ok" | "error"; count: number; error?: string }>>({});
  const [localEvents, setLocalEvents] = useState<CalEvent[]>([]);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [expandedCal, setExpandedCal] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photoPlaying, setPhotoPlaying] = useState(true);
  const [photoFull, setPhotoFull] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>(DEFAULT_PHOTOS);
  const [albumUrl, setAlbumUrl] = useState("");
  const [albumLabel, setAlbumLabel] = useState("");
  const [albumNote, setAlbumNote] = useState("");
  const [albumStatus, setAlbumStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [albumReload, setAlbumReload] = useState(0);
  const proxiedPhotos = useRef<Set<string>>(new Set());
  const [tickerPaused, setTickerPaused] = useState(false);
  const [topic, setTopic] = useState<Topic>("All");
  const [headlines, setHeadlines] = useState<Headline[]>(SAMPLE_HEADLINES);
  const [newsLive, setNewsLive] = useState(false);
  const [location, setLocation] = useState<LocationSetting>(DEFAULT_LOCATION);
  const [weather, setWeather] = useState<WeatherPayload>(fallbackWeather());
  const [youtube, setYoutube] = useState<YoutubeSetting>({ presetId: "bloomberg", custom: "" });
  const [videoId, setVideoId] = useState(YOUTUBE_PRESETS[1].fallbackVideoId);
  const [mediaFace, setMediaFace] = useState<0 | 1 | 2>(0);
  const [spotifyUrl, setSpotifyUrl] = useState<string>(DEFAULT_SPOTIFY_URL);
  const [spotifyOpen, setSpotifyOpen] = useState(false);
  const [spotifyDraft, setSpotifyDraft] = useState<string>(DEFAULT_SPOTIFY_URL);
  const [spotifyNote, setSpotifyNote] = useState("");
  const [tvChannel, setTvChannel] = useState("abc");
  const [tvVideos, setTvVideos] = useState<Record<string, { videoId: string; live: boolean }>>({
    abc: { videoId: "", live: false },
    livenow: { videoId: "", live: false },
    nbc: { videoId: "", live: false },
  });
  const [videoOk, setVideoOk] = useState(true);
  const [keepAwake, setKeepAwake] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [calDraft, setCalDraft] = useState("");
  const [calNote, setCalNote] = useState("");
  const [albumOpen, setAlbumOpen] = useState(false);
  const [albumDraft, setAlbumDraft] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cityDraft, setCityDraft] = useState(DEFAULT_LOCATION.query);
  const [settingsNote, setSettingsNote] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventTime, setEventTime] = useState("09:00");
  const [eventCategory, setEventCategory] = useState<Category>("Family");
  const [eventPlace, setEventPlace] = useState("Home");
  const [hydrated, setHydrated] = useState(false);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const theme = makeTheme(bg);

  useEffect(() => {
    const storedLayout = readString(STORAGE_KEYS.layout, "calendar") as LayoutId;
    if (storedLayout === "calendar" || storedLayout === "family" || storedLayout === "hub") setLayout(storedLayout);
    setBarHidden(readJson(STORAGE_KEYS.barHidden, false));
    setBg(normalizeHex(readString(STORAGE_KEYS.bg, DEFAULT_BG)));
    // Multiple calendars: load the saved list, migrating the old single-calendar key so an
    // already-saved iCal link stays connected.
    const storedList = readJson<ConnectedCalendar[] | null>(STORAGE_KEYS.calendars, null);
    if (Array.isArray(storedList)) {
      setCalendars(storedList.filter((c) => c && typeof c.url === "string" && c.url));
    } else {
      const legacy = readString(STORAGE_KEYS.calendarUrl);
      if (legacy) {
        const migrated: ConnectedCalendar[] = [{ id: "cal-migrated", name: calendarLabel(legacy), url: legacy, color: CALENDAR_COLORS[0] }];
        setCalendars(migrated);
        writeJson(STORAGE_KEYS.calendars, migrated);
      }
    }
    setLocalEvents(readJson<CalEvent[]>(STORAGE_KEYS.localEvents, []));
    const storedAlbum = readString(STORAGE_KEYS.albumUrl);
    setAlbumUrl(storedAlbum);
    setAlbumDraft(storedAlbum);
    setLocation(readJson(STORAGE_KEYS.location, DEFAULT_LOCATION));
    setCityDraft(readJson(STORAGE_KEYS.location, DEFAULT_LOCATION).query);
    setYoutube(readJson(STORAGE_KEYS.youtube, { presetId: "bloomberg", custom: "" }));
    const storedSpotify = readString(STORAGE_KEYS.spotify, DEFAULT_SPOTIFY_URL);
    setSpotifyUrl(parseSpotifyLink(storedSpotify) ? storedSpotify : DEFAULT_SPOTIFY_URL);
    setSpotifyDraft(parseSpotifyLink(storedSpotify) ? storedSpotify : DEFAULT_SPOTIFY_URL);
    const storedFace = readString(STORAGE_KEYS.mediaFace, "0");
    if (storedFace === "1" || storedFace === "2") setMediaFace(Number(storedFace) as 1 | 2);
    const storedTv = readString(STORAGE_KEYS.tvChannel, "abc");
    if (storedTv === "abc" || storedTv === "livenow" || storedTv === "nbc") setTvChannel(storedTv);
    setKeepAwake(readJson(STORAGE_KEYS.keepAwake, false));
    const storedTopic = readString(STORAGE_KEYS.topic, "All") as Topic;
    if (storedTopic === "All" || storedTopic === "Markets" || storedTopic === "Tech" || storedTopic === "Local") setTopic(storedTopic);
    setHydrated(true);
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!hydrated) return;
    writeString(STORAGE_KEYS.layout, layout);
    writeJson(STORAGE_KEYS.barHidden, barHidden);
    writeString(STORAGE_KEYS.bg, bg);
    writeJson(STORAGE_KEYS.calendars, calendars);
    writeJson(STORAGE_KEYS.localEvents, localEvents);
    writeString(STORAGE_KEYS.albumUrl, albumUrl);
    writeJson(STORAGE_KEYS.location, location);
    writeJson(STORAGE_KEYS.youtube, youtube);
    writeString(STORAGE_KEYS.spotify, spotifyUrl);
    writeString(STORAGE_KEYS.mediaFace, String(mediaFace));
    writeString(STORAGE_KEYS.tvChannel, tvChannel);
    writeJson(STORAGE_KEYS.keepAwake, keepAwake);
    writeString(STORAGE_KEYS.topic, topic);
  }, [hydrated, layout, barHidden, bg, calendars, localEvents, albumUrl, location, youtube, spotifyUrl, mediaFace, tvChannel, keepAwake, topic]);

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClock(formatClock(d));
      setLongDate(formatLongDate(d));
      setToday(todayIso(d));
    };
    tick();
    const id = window.setInterval(tick, 15000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!photoPlaying || photos.length === 0) return;
    const id = window.setInterval(() => setPhotoIndex((p) => (p + 1) % photos.length), 25000);
    return () => window.clearInterval(id);
  }, [photoPlaying, photos.length]);

  const calendarsKey = calendars.map((c) => c.id + "|" + c.url).join("\n");

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    if (!calendars.length) {
      setFeedEvents([]);
      setFeedStatus({});
      return;
    }
    setFeedStatus(Object.fromEntries(calendars.map((c) => [c.id, { state: "loading" as const, count: 0 }])));
    const start = new Date();
    start.setMonth(start.getMonth() - 2);
    const end = new Date();
    end.setMonth(end.getMonth() + 10);
    void Promise.all(
      calendars.map(async (cal) => {
        try {
          const res = await fetch("/api/ics?url=" + encodeURIComponent(cal.url));
          if (!res.ok) {
            const err = (await res.json().catch(() => ({ error: "Could not load calendar." }))) as { error?: string };
            return { cal, events: [] as CalEvent[], error: err.error || "Could not load calendar." };
          }
          const text = await res.text();
          const parsed = parseIcs(text, start, end).map((ev) => ({
            ...ev,
            id: cal.id + "-" + ev.id,
            calendarId: cal.id,
            calendarName: cal.name,
            color: cal.color,
          }));
          return { cal, events: parsed, error: "" };
        } catch {
          return { cal, events: [] as CalEvent[], error: "Could not load calendar." };
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      setFeedEvents(results.flatMap((r) => r.events));
      setFeedStatus(
        Object.fromEntries(
          results.map((r) => [r.cal.id, r.error ? { state: "error" as const, count: 0, error: r.error } : { state: "ok" as const, count: r.events.length }]),
        ),
      );
    });
    const refresh = window.setInterval(() => setFeedTick((n) => n + 1), 30 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, calendarsKey, feedTick]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const loadAlbum = async (background = false) => {
      if (!albumUrl) {
        setPhotos(DEFAULT_PHOTOS);
        setAlbumLabel("");
        setPhotoIndex(0);
        setAlbumStatus("idle");
        return;
      }
      if (!background) {
        setAlbumStatus("loading");
        setAlbumNote("Loading photos from the shared album…");
      }
      try {
        const res = await fetch("/api/icloud-album?url=" + encodeURIComponent(albumUrl), { cache: "no-store" });
        const data = (await res.json()) as { ok?: boolean; name?: string; photos?: Photo[]; error?: string };
        if (cancelled) return;
        if (data.ok && data.photos?.length) {
          proxiedPhotos.current = new Set();
          setPhotos(data.photos);
          setAlbumLabel(data.name || "iCloud Shared Album");
          setAlbumNote("Loaded " + data.photos.length + " photo" + (data.photos.length === 1 ? "" : "s") + " from " + (data.name || "the shared album") + ".");
          setAlbumStatus("ok");
          if (!background) setPhotoIndex(0);
        } else if (!background) {
          setPhotos(DEFAULT_PHOTOS);
          setAlbumLabel("");
          setAlbumStatus("error");
          setAlbumNote((data.error || "The album couldn't be loaded.") + " Showing the default photos for now.");
        }
      } catch {
        if (cancelled || background) return;
        setPhotos(DEFAULT_PHOTOS);
        setAlbumLabel("");
        setAlbumStatus("error");
        setAlbumNote("HomeBoard couldn't reach the album service. Check the connection and try Save again. Showing the default photos for now.");
      }
    };
    void loadAlbum();
    // iCloud image links are signed and expire, so refresh the album every 10 minutes.
    const refresh = window.setInterval(() => void loadAlbum(true), 10 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(refresh);
    };
  }, [hydrated, albumUrl, albumReload]);

  useEffect(() => {
    if (!hydrated) return;
    const loadWx = async () => {
      try {
        const qs = new URLSearchParams({
          lat: String(location.latitude),
          lon: String(location.longitude),
          name: location.name,
          tz: location.timezone,
        });
        const res = await fetch("/api/weather?" + qs.toString());
        const data = (await res.json()) as WeatherPayload;
        setWeather(data);
      } catch {
        setWeather(fallbackWeather(location));
      }
    };
    void loadWx();
    const id = window.setInterval(() => void loadWx(), 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [hydrated, location]);

  useEffect(() => {
    const loadNews = async () => {
      try {
        const res = await fetch("/api/news");
        const data = (await res.json()) as { headlines?: Headline[]; live?: boolean };
        if (data.headlines?.length) {
          setHeadlines(data.headlines);
          setNewsLive(Boolean(data.live));
        }
      } catch {
        setHeadlines(SAMPLE_HEADLINES);
        setNewsLive(false);
      }
    };
    void loadNews();
    const id = window.setInterval(() => void loadNews(), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const resolve = async () => {
      setVideoOk(true);
      const custom = parseYoutubeInput(youtube.custom);
      if (custom.videoId) {
        setVideoId(custom.videoId);
        return;
      }
      const preset = YOUTUBE_PRESETS.find((p) => p.id === youtube.presetId) ?? YOUTUBE_PRESETS[1];
      const channelId = custom.channelId || preset.channelId;
      try {
        const res = await fetch("/api/youtube-live?channel=" + encodeURIComponent(channelId));
        const data = (await res.json()) as { videoId?: string };
        setVideoId(data.videoId || preset.fallbackVideoId);
      } catch {
        setVideoId(preset.fallbackVideoId);
      }
    };
    void resolve();
  }, [hydrated, youtube]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const channels = [
      { id: "abc", channelId: "UCBi2mrWuNuyYy4gbM6fU18Q" },
      { id: "livenow", channelId: "UCJg9wBPyKMNA5sRDnvzmkdg" },
      { id: "nbc", channelId: "UCeY0bbntWzzVIaj2z3QigXg" },
    ];
    const load = async () => {
      const next: Record<string, { videoId: string; live: boolean }> = {};
      await Promise.all(
        channels.map(async (ch) => {
          try {
            const res = await fetch("/api/youtube-live?channel=" + encodeURIComponent(ch.channelId));
            const data = (await res.json()) as { videoId?: string; live?: boolean };
            if (data.videoId) next[ch.id] = { videoId: data.videoId, live: Boolean(data.live) };
          } catch {
            /* keep previous */
          }
        }),
      );
      if (!cancelled && Object.keys(next).length) setTvVideos((prev) => ({ ...prev, ...next }));
    };
    void load();
    const id = window.setInterval(() => void load(), 10 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [hydrated]);

  useEffect(() => {
    if (!keepAwake || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let cancelled = false;
    const request = async () => {
      try {
        wakeRef.current = await navigator.wakeLock.request("screen");
      } catch {
        wakeRef.current = null;
      }
    };
    void request();
    const onVis = () => {
      if (!cancelled && document.visibilityState === "visible") void request();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      void wakeRef.current?.release();
      wakeRef.current = null;
    };
  }, [keepAwake]);

  const events = useMemo(() => {
    const base = calendars.length ? feedEvents : sampleEvents(today);
    return [...base, ...localEvents];
  }, [calendars.length, feedEvents, localEvents, today]);

  const photo = photos[photoIndex] ?? DEFAULT_PHOTOS[0];

  const onPhotoError = (src: string) => {
    if (!/^https:\/\//i.test(src) || proxiedPhotos.current.has(src)) return;
    proxiedPhotos.current.add(src);
    // Direct iCloud image failed: retry once through HomeBoard's own image proxy.
    setPhotos((prev) => prev.map((ph) => (ph.src === src ? { ...ph, src: "/api/photo-proxy?u=" + encodeURIComponent(src) } : ph)));
  };
  const dayEvents = openDay ? events.filter((e) => e.date === openDay) : [];
  const todayEvents = events.filter((e) => e.date === today);
  const upcoming = events.filter((e) => e.date > today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  const tickerItems = headlines.filter((h) => topic === "All" || h.topic === topic);
  const loop = tickerItems.concat(tickerItems);
  const tickerTrackRef = useRef<HTMLDivElement | null>(null);
  const [tickerSeconds, setTickerSeconds] = useState(90);

  // Pace the ticker by distance: ~45 px/second (calm TV reading speed), never faster than one loop per 90s.
  useEffect(() => {
    const track = tickerTrackRef.current;
    if (!track) return;
    const update = () => {
      const half = track.scrollWidth / 2;
      const seconds = Math.max(90, Math.round(half / 45));
      setTickerSeconds((prev) => (prev === seconds ? prev : seconds));
    };
    update();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    observer?.observe(track);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [loop.length, topic, headlines]);
  const sourceLabel = calendars.length === 0 ? "" : calendars.length === 1 ? calendars[0].name : calendars.length + " calendars";

  const normalizeCalUrl = (url: string) => url.trim().replace(/^webcal:\/\//i, "https://");

  const addCalendar = (url: string, name?: string) => {
    const value = url.trim();
    if (!value) {
      setCalNote("Paste a webcal:// or https:// .ics link first.");
      return;
    }
    if (calendars.some((c) => normalizeCalUrl(c.url) === normalizeCalUrl(value))) {
      setCalNote("That calendar is already connected.");
      return;
    }
    const used = new Set(calendars.map((c) => c.color));
    const color = CALENDAR_COLORS.find((c) => !used.has(c)) ?? CALENDAR_COLORS[calendars.length % CALENDAR_COLORS.length];
    const label = (name ?? "").trim() || calendarLabel(value);
    const next: ConnectedCalendar = { id: "cal-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: label, url: value, color };
    setCalendars((prev) => [...prev, next]);
    setCalDraft("");
    setCalNameDraft("");
    setCalNote("Added " + label + ". Loading its events…");
  };

  const removeCalendar = (id: string) => {
    const target = calendars.find((c) => c.id === id);
    setCalendars((prev) => prev.filter((c) => c.id !== id));
    setFeedEvents((prev) => prev.filter((ev) => ev.calendarId !== id));
    setCalNote(target ? "Removed " + target.name + "." : "Calendar removed.");
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const saveAlbum = (link: string) => {
    const value = link.trim();
    if (!value) {
      setAlbumNote("Paste an iCloud Shared Album link first.");
      return;
    }
    setAlbumUrl(value);
    setAlbumDraft(value);
    setAlbumNote("Saved in this browser. Loading photos…");
    setAlbumStatus("loading");
    // Keep the dialog open so the result ("Loaded 24 photos" or the exact error) is visible.
    if (value === albumUrl) setAlbumReload((n) => n + 1);
  };

  const saveLocation = async () => {
    const q = cityDraft.trim();
    if (!q) {
      setSettingsNote("Enter a city or ZIP.");
      return;
    }
    setSettingsNote("Looking up location…");
    try {
      const res = await fetch("/api/geocode?q=" + encodeURIComponent(q));
      const data = (await res.json()) as LocationSetting & { error?: string };
      if (!res.ok || data.error) {
        setSettingsNote(data.error || "Could not find that place.");
        return;
      }
      setLocation(data);
      setSettingsNote("Weather set to " + data.name + ".");
    } catch {
      setSettingsNote("Could not look up that place.");
    }
  };

  const addLocalEvent = (e: FormEvent) => {
    e.preventDefault();
    if (!openDay || !eventTitle.trim()) return;
    const [hh, mm] = eventTime.split(":").map(Number);
    const hour = Number.isFinite(hh) ? hh : 9;
    const minute = Number.isFinite(mm) ? mm : 0;
    const ap = hour >= 12 ? "PM" : "AM";
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    const next: CalEvent = {
      id: "local-" + Date.now(),
      date: openDay,
      time: h12 + ":" + String(minute).padStart(2, "0") + " " + ap,
      title: eventTitle.trim(),
      category: eventCategory,
      place: eventPlace.trim() || "Home",
      source: "local",
    };
    setLocalEvents((prev) => [...prev, next]);
    setEventTitle("");
  };

  const calendar = (large?: boolean, expand?: boolean) => {
    const cells = monthCells(year, month);
    const weeks = cells.length / 7;
    return (
      <div
        className={"hb-panel hb-cal-panel" + (expand ? " expandable" : "")}
        style={{ height: "100%" }}
        onClick={
          expand
            ? (e) => {
                const t = e.target as HTMLElement;
                // Day cells open that day's events; header controls keep their own actions.
                if (t.closest(".hb-day") || t.closest("button") || t.closest("a") || t.closest("input")) return;
                setExpandedCal(true);
              }
            : undefined
        }
        title={expand ? "Click the calendar (outside a day) to expand it" : undefined}
      >
        <div className="hb-cal-head">
          <div className={"hb-month" + (large ? " large" : "")}>
            {MONTHS[month]} {year}
          </div>
          <div className="hb-row">
            <Btn label="Previous month" onClick={() => shiftMonth(-1)}>
              ‹
            </Btn>
            <Btn
              onClick={() => {
                const d = new Date();
                setYear(d.getFullYear());
                setMonth(d.getMonth());
              }}
            >
              Today
            </Btn>
            <Btn label="Next month" onClick={() => shiftMonth(1)}>
              ›
            </Btn>
            <Btn active={Boolean(sourceLabel)} onClick={() => setCalOpen(true)}>
              {sourceLabel || "Connect Calendar"}
            </Btn>
          </div>
        </div>
        <div className="hb-weekdays">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="hb-days" style={{ gridTemplateRows: "repeat(" + weeks + ", 1fr)" }}>
          {cells.map((c) => {
            const dayEv = events.filter((e) => e.date === c.date);
            const isToday = c.date === today;
            return (
              <button
                key={c.date + String(c.inMonth)}
                type="button"
                className={"hb-day" + (c.inMonth ? "" : " out")}
                onClick={() => setOpenDay(c.date)}
                aria-label={prettyDate(c.date) + (dayEv.length ? ", " + dayEv.length + " events" : "")}
              >
                <span className={"hb-day-num" + (large ? " large" : "") + (isToday ? " today" : "")}>{c.day}</span>
                <span className="hb-dots">
                  {dayEv.slice(0, 3).map((ev) => (
                    <span key={ev.id} className="hb-dot" style={{ background: ev.color || CAT_COLOR[ev.category] }} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const photoFrame = (tall?: boolean) => (
    <div className={"hb-panel hb-photo" + (tall ? " tall" : "")} style={{ flex: tall ? 1.6 : 1 }}>
      <div className="hb-photo-stage">
        {photos.map((p, i) => (
          <div key={p.src + i} className={"hb-photo-slide" + (i === photoIndex ? " show" : "")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hb-photo-bg" src={p.src} alt="" aria-hidden="true" referrerPolicy="no-referrer" onError={() => onPhotoError(p.src)} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hb-photo-fg" src={p.src} alt={p.alt} referrerPolicy="no-referrer" onError={() => onPhotoError(p.src)} />
          </div>
        ))}
        <div className="hb-photo-caption">
          <div>
            <div style={{ fontWeight: 650, fontSize: 14 }}>{photo.caption}</div>
            <div style={{ fontSize: 12, opacity: 0.9 }}>
              {photo.when}
              {albumLabel ? " · " + albumLabel : ""}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <button type="button" className="hb-photo-btn" aria-label="Previous photo" onClick={() => setPhotoIndex((p) => (p + photos.length - 1) % photos.length)}>
              ‹
            </button>
            <button type="button" className="hb-photo-btn" onClick={() => setPhotoPlaying((p) => !p)}>
              {photoPlaying ? "Pause" : "Play"}
            </button>
            <button type="button" className="hb-photo-btn" aria-label="Next photo" onClick={() => setPhotoIndex((p) => (p + 1) % photos.length)}>
              ›
            </button>
            <button type="button" className="hb-photo-btn" onClick={() => setPhotoFull(true)}>
              Expand
            </button>
            <button type="button" className="hb-photo-btn" onClick={() => setAlbumOpen(true)}>
              {albumLabel || "Shared Album Link"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const mediaTitles = ["News", "Music", "TV"] as const;
  const spotifyEmbed = parseSpotifyLink(spotifyUrl) ?? parseSpotifyLink(DEFAULT_SPOTIFY_URL)!;
  const spotifyDraftParsed = parseSpotifyLink(spotifyDraft);
  const tvVideo = tvVideos[tvChannel];
  const cycleMedia = () => setMediaFace((face) => ((face + 1) % 3) as 0 | 1 | 2);

  const trading = (
    <div className="hb-panel hb-trading" style={{ flex: 1 }}>
      <button
        type="button"
        className="hb-cal-head hb-media-head"
        style={{ marginBottom: 6 }}
        aria-label={mediaTitles[mediaFace] + ". Tap to flip to " + mediaTitles[(mediaFace + 1) % 3]}
        onClick={cycleMedia}
      >
        <div style={{ fontSize: 13, fontWeight: 700 }}>{mediaTitles[mediaFace]}</div>
        <div className="hb-media-meta">
          <span className="hb-media-dots" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className={"hb-media-dot" + (mediaFace === i ? " on" : "")} />
            ))}
          </span>
          <span className="hb-muted" style={{ fontSize: 11 }}>
            Tap to flip
          </span>
        </div>
      </button>

      {mediaFace === 0 ? (
        <>
          <div className="hb-video">
            {videoOk && videoId ? (
              <iframe
                key={videoId}
                src={embedUrl(videoId)}
                title="News"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                onError={() => setVideoOk(false)}
              />
            ) : (
              <div style={{ height: "100%", minHeight: 120, display: "grid", placeItems: "center", color: "#F4EFE6", padding: 16, textAlign: "center" }}>
                Stream unavailable. Pick another channel or paste a YouTube Live link.
              </div>
            )}
            <div className="hb-live">LIVE</div>
          </div>
          <input
            className="hb-input"
            style={{ marginTop: 6 }}
            value={youtube.custom}
            placeholder="Paste a YouTube Live URL or video ID"
            aria-label="Custom YouTube Live URL"
            onChange={(e) => setYoutube((prev) => ({ ...prev, custom: e.target.value }))}
          />
          <div className="hb-channel-bar" role="group" aria-label="News channels">
            {YOUTUBE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={"hb-btn hb-channel-btn" + (!youtube.custom && youtube.presetId === preset.id ? " active" : "")}
                aria-pressed={!youtube.custom && youtube.presetId === preset.id}
                onClick={() => setYoutube({ presetId: preset.id, custom: "" })}
              >
                {preset.id === "schwab" ? "Schwab" : preset.id === "yahoo" ? "Yahoo" : preset.id === "bloomberg" ? "Bloomberg" : preset.name}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {mediaFace === 1 ? (
        <>
          <div className="hb-video hb-music">
            <iframe
              key={spotifyEmbed.embedUrl}
              src={spotifyEmbed.embedUrl}
              title="Spotify"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          </div>
          <div className="hb-channel-bar" role="group" aria-label="Music presets">
            {SPOTIFY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={"hb-btn hb-channel-btn" + (spotifyEmbed.id === parseSpotifyLink(preset.url)?.id ? " active" : "")}
                aria-pressed={spotifyEmbed.id === parseSpotifyLink(preset.url)?.id}
                onClick={() => setSpotifyUrl(preset.url)}
              >
                {preset.name}
              </button>
            ))}
            <button
              type="button"
              className="hb-btn hb-channel-btn"
              aria-label="Change Spotify Link"
              onClick={() => {
                setSpotifyDraft(spotifyUrl);
                setSpotifyNote("");
                setSpotifyOpen(true);
              }}
            >
              Change Link
            </button>
          </div>
        </>
      ) : null}

      {mediaFace === 2 ? (
        <>
          <div className="hb-video">
            {tvVideo?.videoId ? (
              <iframe
                key={tvVideo.videoId}
                src={embedUrl(tvVideo.videoId)}
                title="TV"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div style={{ height: "100%", minHeight: 80, display: "grid", placeItems: "center", color: "#F4EFE6", padding: 12, textAlign: "center" }}>
                Finding the live TV stream…
              </div>
            )}
            <div className="hb-live">LIVE</div>
          </div>
          <div className="hb-channel-bar" role="group" aria-label="TV channels">
            {[
              { id: "abc", name: "ABC Live" },
              { id: "livenow", name: "LiveNOW" },
              { id: "nbc", name: "NBC News" },
            ].map((ch) => (
              <button
                key={ch.id}
                type="button"
                className={"hb-btn hb-channel-btn" + (tvChannel === ch.id ? " active" : "")}
                aria-pressed={tvChannel === ch.id}
                onClick={() => setTvChannel(ch.id)}
              >
                {ch.name}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );

  const ticker = (
    <div className="hb-panel hb-ticker">
      <Btn onClick={() => setTickerPaused((p) => !p)}>{tickerPaused ? "Play" : "Pause"}</Btn>
      <div className="hb-row hb-ticker-filters">
        {(["All", "Markets", "Tech", "Local"] as Topic[]).map((tp) => (
          <Btn key={tp} active={topic === tp} onClick={() => setTopic(tp)}>
            {tp}
          </Btn>
        ))}
      </div>
      <div className="hb-ticker-window">
        <div
          ref={tickerTrackRef}
          className={"hb-ticker-track" + (tickerPaused ? " paused" : "")}
          style={{ animationDuration: tickerSeconds + "s" }}
        >
          {(loop.length ? loop : SAMPLE_HEADLINES.concat(SAMPLE_HEADLINES)).map((h, i) => (
            <span key={h.text + i} className="hb-ticker-item">
              <b>{h.topic}</b>
              {h.text}
              {!newsLive ? " · sample" : ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );

  let body = null;
  if (layout === "calendar") {
    body = (
      <div className="hb-layout-calendar">
        {calendar(false, true)}
        <div className="hb-col">
          <WeatherCard weather={weather} location={location} compact />
          {photoFrame(false)}
          {trading}
        </div>
      </div>
    );
  } else if (layout === "family") {
    body = (
      <div className="hb-layout-family">
        <div className="hb-col">
          {photoFrame(true)}
          <div className="hb-family-bottom">
            <WeatherCard weather={weather} location={location} />
            {trading}
          </div>
        </div>
        {calendar(false, true)}
      </div>
    );
  } else {
    body = (
      <div className="hb-col" style={{ flex: 1 }}>
        <div className="hb-hub-top">
          <div className="hb-panel" style={{ justifyContent: "center" }}>
            <div className="hb-muted" style={{ fontSize: 12, fontWeight: 600 }}>
              {longDate}
            </div>
            <div style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.05 }}>{clock}</div>
            <div className="hb-muted" style={{ fontSize: 13 }}>
              HomeBoard
            </div>
          </div>
          <WeatherCard weather={weather} location={location} compact />
          <div className="hb-panel" style={{ justifyContent: "center", gap: 6 }}>
            <div className="hb-muted" style={{ fontSize: 12, fontWeight: 600 }}>
              Today
            </div>
            <div style={{ fontSize: 14, fontWeight: 650 }}>
              {todayEvents.length
                ? todayEvents.length + " event" + (todayEvents.length === 1 ? "" : "s") + " · " + todayEvents[0].title + ", " + todayEvents[0].time
                : "No events today"}
            </div>
            <div style={{ fontSize: 14 }}>
              {upcoming ? "Next: " + upcoming.title + ", " + prettyDate(upcoming.date) + " " + upcoming.time : "No upcoming events loaded"}
            </div>
            <div className="hb-muted" style={{ fontSize: 13 }}>
              Photos rotating · {photo.caption}
            </div>
          </div>
        </div>
        <div className="hb-hub-bottom">
          {calendar(false, true)}
          {photoFrame(true)}
          {trading}
        </div>
      </div>
    );
  }

  const overlayStyle: CSSProperties = { zIndex: 24 };

  return (
    <div className="hb-shell">
      <div className="hb-stage">
        {!barHidden ? (
          <div className="hb-panel hb-bar">
            <div style={{ marginRight: 6 }}>
              <div className="hb-brand-title">HomeBoard</div>
            </div>
            {(
              [
                ["calendar", "Calendar First"],
                ["family", "Family & Frame"],
                ["hub", "Widescreen Hub"],
              ] as [LayoutId, string][]
            ).map(([id, label]) => (
              <Btn key={id} active={layout === id} onClick={() => setLayout(id)}>
                {label}
              </Btn>
            ))}
            <div className="hb-row" style={{ marginLeft: "auto" }}>
              {SWATCHES.map((s) => (
                <button
                  key={s.hex}
                  type="button"
                  title={s.name}
                  aria-label={s.name}
                  className={"hb-swatch" + (bg.toLowerCase() === s.hex.toLowerCase() ? " active" : "")}
                  onClick={() => setBg(s.hex)}
                  style={{ background: s.hex }}
                />
              ))}
              <label className="hb-muted" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600 }}>
                Custom
                <input className="hb-color" type="color" value={bg} aria-label="Custom background color" onChange={(e) => setBg(e.target.value.toUpperCase())} />
              </label>
              <Btn onClick={() => setSettingsOpen(true)}>Settings</Btn>
              <Btn onClick={() => setBarHidden(true)}>Hide bar</Btn>
            </div>
          </div>
        ) : (
          <div className="hb-showbar">
            <Btn onClick={() => setBarHidden(false)}>Show bar</Btn>
          </div>
        )}
        {body}
        {ticker}
      </div>

      {openDay ? (
        <div className="hb-overlay" role="dialog" aria-modal="true" aria-label={"Events for " + prettyDate(openDay)} onClick={() => setOpenDay(null)}>
          <div className="hb-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="hb-cal-head">
              <div>
                <div className="hb-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                  {calendars.length ? "Calendar" : "Sample day"}
                </div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{prettyDate(openDay)}</div>
              </div>
              <Btn onClick={() => setOpenDay(null)}>Close</Btn>
            </div>
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              {dayEvents.length === 0 ? (
                <div className="hb-muted" style={{ fontSize: 14 }}>
                  An open day. Add a local event to keep it on this TV.
                </div>
              ) : (
                dayEvents.map((ev) => (
                  <div key={ev.id} className="hb-event">
                    <div style={{ fontWeight: 700 }}>{ev.time}</div>
                    <div>
                      <div style={{ fontWeight: 650 }}>{ev.title}</div>
                      <div className="hb-muted" style={{ fontSize: 12 }}>
                        {ev.calendarName ? (
                          <span style={{ color: ev.color || CAT_COLOR[ev.category], fontWeight: 700 }}>● {ev.calendarName}</span>
                        ) : (
                          <span style={{ color: CAT_COLOR[ev.category], fontWeight: 700 }}>{ev.category}</span>
                        )}
                        {ev.calendarName ? " · " + ev.category : ""}
                        {" · "}
                        {ev.place}
                        {ev.source === "local" ? " · local" : ""}
                      </div>
                    </div>
                    {ev.source === "local" ? (
                      <Btn onClick={() => setLocalEvents((prev) => prev.filter((item) => item.id !== ev.id))}>Delete</Btn>
                    ) : (
                      <span />
                    )}
                  </div>
                ))
              )}
            </div>
            <form onSubmit={addLocalEvent} style={{ marginTop: 14, display: "grid", gap: 8 }}>
              <input className="hb-input" style={{ marginTop: 0 }} value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Event title" aria-label="Event title" />
              <div className="hb-row">
                <input className="hb-input" style={{ marginTop: 0, width: 120 }} type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} aria-label="Event time" />
                <select className="hb-select" style={{ marginTop: 0, width: 130 }} value={eventCategory} onChange={(e) => setEventCategory(e.target.value as Category)} aria-label="Event category">
                  <option>Family</option>
                  <option>Trading</option>
                  <option>Home</option>
                  <option>Errand</option>
                </select>
                <input className="hb-input" style={{ marginTop: 0, flex: 1 }} value={eventPlace} onChange={(e) => setEventPlace(e.target.value)} placeholder="Place" aria-label="Event place" />
              </div>
              <button type="submit" className="hb-btn active">
                Add event
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {expandedCal ? (
        <div className="hb-full" style={{ background: bg, padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
            <Btn onClick={() => setExpandedCal(false)}>Back to dashboard</Btn>
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>{calendar(true, false)}</div>
        </div>
      ) : null}

      {photoFull ? (
        <div className="hb-full" style={{ background: "#2C2824" }}>
          {photos.map((p, i) => (
            <div key={p.src + i} className="hb-photo-slide hb-full-photo" style={{ opacity: i === photoIndex ? 1 : 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="hb-photo-bg" src={p.src} alt="" aria-hidden="true" referrerPolicy="no-referrer" onError={() => onPhotoError(p.src)} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="hb-photo-fg" src={p.src} alt={p.alt} referrerPolicy="no-referrer" onError={() => onPhotoError(p.src)} />
            </div>
          ))}
          <div style={{ position: "absolute", left: 20, bottom: 20, color: "#FFF8F0" }}>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{photo.caption}</div>
            <div style={{ fontSize: 14 }}>{photo.when}</div>
          </div>
          <div style={{ position: "absolute", right: 20, bottom: 20, display: "flex", gap: 8 }}>
            <button type="button" className="hb-photo-btn" onClick={() => setPhotoIndex((p) => (p + photos.length - 1) % photos.length)}>
              Previous
            </button>
            <button type="button" className="hb-photo-btn" onClick={() => setPhotoPlaying((p) => !p)}>
              {photoPlaying ? "Pause" : "Play"}
            </button>
            <button type="button" className="hb-photo-btn" onClick={() => setPhotoIndex((p) => (p + 1) % photos.length)}>
              Next
            </button>
            <button type="button" className="hb-photo-btn" onClick={() => setPhotoFull(false)}>
              Close frame
            </button>
          </div>
        </div>
      ) : null}

      {calOpen ? (
        <div className="hb-overlay" style={overlayStyle} role="dialog" aria-modal="true" aria-label="Connect calendars" onClick={() => setCalOpen(false)}>
          <div className="hb-dialog hb-cal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="hb-cal-head">
              <div>
                <div className="hb-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                  Calendar sources
                </div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>Connect Calendars</div>
              </div>
              <Btn onClick={() => setCalOpen(false)}>Close</Btn>
            </div>
            <p className="hb-muted" style={{ marginTop: 10, fontSize: 14, lineHeight: 1.4 }}>
              Add as many calendars as you like: Apple iCloud public calendars (webcal:// or https:// .ics), Google, or Outlook. Each one keeps its own color, and adding a new one never replaces the others. Links stay in this browser.
            </p>

            <div style={{ marginTop: 12, fontSize: 13, fontWeight: 700 }}>
              Connected calendars{calendars.length ? " (" + calendars.length + ")" : ""}
            </div>
            <div className="hb-cal-list">
              {calendars.length === 0 ? (
                <div className="hb-muted" style={{ fontSize: 13, padding: "6px 2px" }}>
                  No calendars connected yet. Sample events are showing.
                </div>
              ) : (
                calendars.map((cal) => {
                  const st = feedStatus[cal.id];
                  const status =
                    !st || st.state === "loading"
                      ? "Loading…"
                      : st.state === "error"
                        ? "Error: " + (st.error || "could not load")
                        : st.count + " event" + (st.count === 1 ? "" : "s") + " loaded";
                  return (
                    <div key={cal.id} className="hb-cal-item">
                      <span className="hb-cal-color" style={{ background: cal.color }} aria-hidden="true" />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cal.name}</div>
                        <div className="hb-muted" style={{ fontSize: 12, color: st?.state === "error" ? "var(--accent)" : undefined }}>
                          {status}
                        </div>
                      </div>
                      <Btn label={"Remove " + cal.name} onClick={() => removeCalendar(cal.id)}>
                        Remove
                      </Btn>
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700 }}>Add Calendar</div>
            <div className="hb-cal-add">
              <input
                className="hb-input"
                style={{ marginTop: 0 }}
                value={calNameDraft}
                aria-label="Calendar name (optional)"
                placeholder="Name (optional)"
                onChange={(e) => setCalNameDraft(e.target.value)}
              />
              <input
                className="hb-input"
                style={{ marginTop: 0 }}
                value={calDraft}
                aria-label="Calendar link"
                placeholder="webcal:// or https:// calendar .ics link"
                onChange={(e) => setCalDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCalendar(calDraft, calNameDraft);
                  }
                }}
              />
            </div>
            <div className="hb-row" style={{ marginTop: 10, justifyContent: "flex-start" }}>
              <Btn active onClick={() => addCalendar(calDraft, calNameDraft)}>
                Add Calendar
              </Btn>
              <Btn
                onClick={() => addCalendar(US_HOLIDAYS_URL, "US Holidays")}
                label="Add US Holidays"
              >
                + Add US Holidays
              </Btn>
            </div>
            {calNote ? (
              <div className="hb-muted" role="status" aria-live="polite" style={{ marginTop: 8, fontSize: 13 }}>
                {calNote}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {spotifyOpen ? (
        <div className="hb-overlay" style={overlayStyle} role="dialog" aria-modal="true" aria-label="Change Spotify Link" onClick={() => setSpotifyOpen(false)}>
          <div className="hb-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="hb-cal-head">
              <div>
                <div className="hb-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                  Music
                </div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>Change Spotify Link</div>
              </div>
              <Btn onClick={() => setSpotifyOpen(false)}>Close</Btn>
            </div>
            <p className="hb-muted" style={{ marginTop: 10, fontSize: 14, lineHeight: 1.4 }}>
              Paste a Spotify playlist, album, artist, track, show, or episode link. HomeBoard turns it into the player shown in the Music tile.
            </p>
            <input
              className="hb-input"
              value={spotifyDraft}
              aria-label="Spotify link"
              placeholder="https://open.spotify.com/playlist/…"
              onChange={(e) => {
                setSpotifyDraft(e.target.value);
                setSpotifyNote("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const parsed = parseSpotifyLink(spotifyDraft);
                  if (!parsed) {
                    setSpotifyNote("That doesn’t look like a Spotify link. Paste a playlist, album, artist, track, show, or episode link.");
                    return;
                  }
                  setSpotifyUrl(spotifyDraft.trim());
                  setSpotifyNote("Saved. The Music tile is playing this " + parsed.type + ".");
                }
              }}
            />
            <div className="hb-row" style={{ marginTop: 12 }}>
              <Btn
                active
                onClick={() => {
                  const parsed = parseSpotifyLink(spotifyDraft);
                  if (!parsed) {
                    setSpotifyNote("That doesn’t look like a Spotify link. Paste a playlist, album, artist, track, show, or episode link.");
                    return;
                  }
                  setSpotifyUrl(spotifyDraft.trim());
                  setSpotifyNote("Saved. The Music tile is playing this " + parsed.type + ".");
                }}
              >
                Save Spotify link
              </Btn>
              <Btn
                onClick={() => {
                  setSpotifyUrl(DEFAULT_SPOTIFY_URL);
                  setSpotifyDraft(DEFAULT_SPOTIFY_URL);
                  setSpotifyNote("Back to the Chill Hits playlist.");
                }}
              >
                Use Chill
              </Btn>
            </div>
            {spotifyDraftParsed ? (
              <div className="hb-spotify-preview">
                <iframe
                  key={spotifyDraftParsed.embedUrl}
                  src={spotifyDraftParsed.embedUrl}
                  title="Spotify preview"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                />
              </div>
            ) : spotifyDraft.trim() ? (
              <div role="status" className="hb-muted" style={{ marginTop: 10, fontSize: 13 }}>
                Waiting for a Spotify playlist, album, artist, track, show, or episode link.
              </div>
            ) : null}
            {spotifyNote ? (
              <div role="status" style={{ marginTop: 10, fontSize: 13 }}>
                {spotifyNote}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {albumOpen ? (
        <div className="hb-overlay" style={overlayStyle} role="dialog" aria-modal="true" aria-label="Shared album link" onClick={() => setAlbumOpen(false)}>
          <div className="hb-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="hb-cal-head">
              <div>
                <div className="hb-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                  Photo frame
                </div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>Shared Album Link</div>
              </div>
              <Btn onClick={() => setAlbumOpen(false)}>Close</Btn>
            </div>
            <p className="hb-muted" style={{ marginTop: 10, fontSize: 14, lineHeight: 1.4 }}>
              Paste the Shared Album’s public link from Photos, such as https://photos.icloud.com/shared/album/… or https://www.icloud.com/sharedalbum/#…. The album needs its public link turned on. If it can’t be loaded, the four default photos keep rotating and the reason shows below.
            </p>
            <input
              className="hb-input"
              value={albumDraft}
              aria-label="Shared album link"
              placeholder="https://www.icloud.com/sharedalbum/#…"
              onChange={(e) => setAlbumDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveAlbum(albumDraft);
                }
              }}
            />
            <div className="hb-row" style={{ marginTop: 12 }}>
              <Btn active onClick={() => saveAlbum(albumDraft)}>
                Save album link
              </Btn>
              {albumUrl ? (
                <Btn
                  onClick={() => {
                    setAlbumUrl("");
                    setAlbumDraft("");
                    setAlbumLabel("");
                    setPhotos(DEFAULT_PHOTOS);
                    setAlbumNote("Shared album cleared. Default photos are rotating.");
                  }}
                >
                  Clear
                </Btn>
              ) : null}
            </div>
            {albumNote ? (
              <div
                role="status"
                aria-live="polite"
                style={{
                  marginTop: 12,
                  fontSize: 13,
                  lineHeight: 1.4,
                  fontWeight: 650,
                  padding: "8px 10px",
                  borderRadius: 10,
                  background: albumStatus === "error" ? "rgba(184, 97, 58, 0.14)" : "var(--chip)",
                  border: "1px solid " + (albumStatus === "error" ? "var(--accent)" : "var(--line)"),
                  color: albumStatus === "error" ? "var(--accent)" : "var(--ink)",
                }}
              >
                {albumStatus === "ok" ? "✓ " : albumStatus === "error" ? "⚠ " : ""}
                {albumNote}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {settingsOpen ? (
        <div className="hb-overlay" style={overlayStyle} role="dialog" aria-modal="true" aria-label="Settings" onClick={() => setSettingsOpen(false)}>
          <div className="hb-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="hb-cal-head">
              <div>
                <div className="hb-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                  HomeBoard
                </div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>Settings</div>
              </div>
              <Btn onClick={() => setSettingsOpen(false)}>Close</Btn>
            </div>
            <p className="hb-muted" style={{ marginTop: 10, fontSize: 14 }}>
              Weather and radar use this city or ZIP. Default is Fort Worth, TX.
            </p>
            <input className="hb-input" value={cityDraft} onChange={(e) => setCityDraft(e.target.value)} aria-label="City or ZIP" placeholder="Fort Worth or 76102" />
            <div className="hb-row" style={{ marginTop: 12 }}>
              <Btn active onClick={() => void saveLocation()}>
                Save location
              </Btn>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 16, fontWeight: 650 }}>
              <input type="checkbox" checked={keepAwake} onChange={(e) => setKeepAwake(e.target.checked)} />
              Keep screen awake
            </label>
            <p className="hb-muted" style={{ marginTop: 6, fontSize: 13 }}>
              Uses the browser wake lock when Silk supports it, so you can test Fire TV sleep behavior.
            </p>
            {settingsNote ? (
              <div className="hb-muted" style={{ marginTop: 8, fontSize: 13 }}>
                {settingsNote}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
