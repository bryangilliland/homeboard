import { NextRequest } from "next/server";
import { YOUTUBE_PRESETS } from "@/lib/defaults";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CHANNEL_ID = /^UC[\w-]{22}$/;
const cache = new Map<string, { at: number; videoId: string; live: boolean }>();
const TTL = 10 * 60 * 1000;

function fallbackFor(channelId: string): string | null {
  return YOUTUBE_PRESETS.find((p) => p.channelId === channelId)?.fallbackVideoId ?? null;
}

async function resolveLive(channelId: string): Promise<{ videoId: string; live: boolean }> {
  const cached = cache.get(channelId);
  if (cached && Date.now() - cached.at < TTL) return cached;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch("https://www.youtube.com/channel/" + channelId + "/live", {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      cache: "no-store",
    });
    const html = await res.text();
    const current = html.match(/"currentVideoEndpoint"[\s\S]{0,400}?"videoId":"([a-zA-Z0-9_-]{11})"/);
    const live = /"isLive":true/.test(html);
    const videoId = current?.[1] || fallbackFor(channelId);
    if (!videoId) throw new Error("No live video found.");
    const payload = { at: Date.now(), videoId, live };
    cache.set(channelId, payload);
    return payload;
  } catch {
    const videoId = fallbackFor(channelId);
    if (!videoId) throw new Error("Could not resolve that live stream.");
    return { videoId, live: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest) {
  const channel = (request.nextUrl.searchParams.get("channel") || "").trim();
  if (!CHANNEL_ID.test(channel)) {
    return Response.json({ error: "Invalid channel id." }, { status: 400 });
  }
  try {
    const result = await resolveLive(channel);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Live stream unavailable.";
    return Response.json({ error: message }, { status: 502 });
  }
}
