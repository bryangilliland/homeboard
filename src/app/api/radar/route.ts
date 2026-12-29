export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let cache: { at: number; payload: unknown } | null = null;
const TTL = 5 * 60 * 1000;

export async function GET() {
  if (cache && Date.now() - cache.at < TTL) {
    return Response.json(cache.payload, { headers: { "cache-control": "no-store" } });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch("https://api.rainviewer.com/public/weather-maps.json", {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "HomeBoard/1.0" },
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error("Radar index unavailable");
    const data = (await res.json()) as {
      host?: string;
      radar?: { past?: { time: number; path: string }[] };
    };
    const host = data.host === "https://tilecache.rainviewer.com" ? data.host : "https://tilecache.rainviewer.com";
    const frames = (data.radar?.past ?? []).slice(-8).map((frame) => ({
      time: frame.time,
      path: frame.path,
    }));
    const payload = { ok: frames.length > 0, host, frames };
    cache = { at: Date.now(), payload };
    return Response.json(payload, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false, host: "", frames: [] }, { headers: { "cache-control": "no-store" } });
  }
}
