import { NextRequest } from "next/server";
import { fetchPublicHttps, normalizeCalendarUrl } from "@/lib/ssrf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; body: string }>();
const TTL = 5 * 60 * 1000;

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url") ?? "";
  if (!raw.trim()) {
    return Response.json({ error: "Missing calendar URL." }, { status: 400 });
  }
  const normalized = normalizeCalendarUrl(raw);
  const cached = cache.get(normalized);
  if (cached && Date.now() - cached.at < TTL) {
    return new Response(cached.body, {
      headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" },
    });
  }
  try {
    const result = await fetchPublicHttps(normalized, {
      timeoutMs: 12000,
      maxBytes: 2_000_000,
      accept: "text/calendar, text/plain, */*",
    });
    if (result.status < 200 || result.status >= 300) {
      return Response.json({ error: "Calendar feed returned " + result.status + "." }, { status: 502 });
    }
    const text = result.body.toString("utf8");
    if (!/BEGIN:VCALENDAR/i.test(text)) {
      return Response.json({ error: "That link did not return an .ics calendar." }, { status: 422 });
    }
    cache.set(normalized, { at: Date.now(), body: text });
    return new Response(text, {
      headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not fetch that calendar.";
    const status = /not allowed|blocked|HTTPS|credentials|valid/i.test(message) ? 400 : 502;
    return Response.json({ error: message }, { status });
  }
}
