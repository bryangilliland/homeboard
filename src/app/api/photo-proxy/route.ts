import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Serves iCloud shared-album images through HomeBoard itself, as a fallback when the
// browser can't load cvws*.icloud-content.com directly. Only Apple content hosts allowed.
const ALLOWED_HOST = /^([a-z0-9-]+\.)*(icloud-content\.com|icloud\.com|cdn-apple\.com)$/i;

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return new Response("Bad image URL.", { status: 400 });
  }
  if (target.protocol !== "https:" || !ALLOWED_HOST.test(target.hostname)) {
    return new Response("Only iCloud photo URLs can be loaded here.", { status: 400 });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const upstream = await fetch(target.toString(), { signal: controller.signal, redirect: "follow" });
    if (!upstream.ok) return new Response("Image unavailable.", { status: upstream.status === 404 ? 404 : 502 });
    const type = upstream.headers.get("content-type") || "";
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "content-type": type.startsWith("image/") ? type : "image/jpeg",
        "cache-control": "public, max-age=600",
      },
    });
  } catch {
    return new Response("Image unavailable.", { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
