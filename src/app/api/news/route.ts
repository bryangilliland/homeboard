import { SAMPLE_HEADLINES } from "@/lib/defaults";
import { NEWS_FEEDS, parseFeed } from "@/lib/rss";
import type { Headline } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let cache: { at: number; headlines: Headline[]; live: boolean } | null = null;
const TTL = 10 * 60 * 1000;

async function fetchFeed(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
        "User-Agent": "HomeBoard/1.0 (news ticker)",
      },
      cache: "no-store",
    });
    if (!res.ok) throw new Error("feed " + res.status);
    const text = await res.text();
    if (text.length > 1_500_000) throw new Error("feed too large");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  if (cache && Date.now() - cache.at < TTL) {
    return Response.json(cache, { headers: { "cache-control": "no-store" } });
  }
  const collected: Headline[] = [];
  await Promise.all(
    NEWS_FEEDS.map(async (feed) => {
      try {
        const xml = await fetchFeed(feed.url);
        collected.push(...parseFeed(xml, feed.topic, feed.source));
      } catch {
        // Keep going; fallback headlines fill gaps.
      }
    }),
  );
  const seen = new Set<string>();
  const unique = collected.filter((item) => {
    const key = item.text.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const buckets: Record<Headline["topic"], Headline[]> = { Markets: [], Tech: [], Local: [] };
  for (const item of unique) buckets[item.topic].push(item);
  const headlines: Headline[] = [];
  for (let i = 0; i < 12; i++) {
    (["Markets", "Tech", "Local"] as const).forEach((topic) => {
      const item = buckets[topic][i];
      if (item) headlines.push(item);
    });
  }
  const live = headlines.length >= 4;
  const payload = {
    at: Date.now(),
    live,
    headlines: live ? headlines.slice(0, 36) : SAMPLE_HEADLINES,
  };
  cache = payload;
  return Response.json(payload, { headers: { "cache-control": "no-store" } });
}
