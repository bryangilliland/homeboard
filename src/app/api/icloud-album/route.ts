import { NextRequest } from "next/server";
import { ICLOUD_LINK_MESSAGE, INVALID_LINK_MESSAGE, loadAlbumFromLink, parseAlbumLink } from "@/lib/icloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; payload: unknown }>();
// iCloud download URLs are signed and expire (new-format albums within ~30 minutes), so keep this short.
const TTL = 10 * 60 * 1000;

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url") ?? "";
  const link = parseAlbumLink(raw);
  if (link.kind === "icloud-link" || link.kind === "invalid") {
    return Response.json(
      { ok: false, error: link.kind === "icloud-link" ? ICLOUD_LINK_MESSAGE : INVALID_LINK_MESSAGE, photos: [] },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  const key = link.kind + ":" + link.token;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < TTL) {
    return Response.json(cached.payload, { headers: { "cache-control": "no-store" } });
  }
  try {
    const album = await loadAlbumFromLink(raw);
    if (!album.photos.length) {
      return Response.json(
        { ok: false, name: album.name, error: "That Shared Album opened, but it has no photos HomeBoard can show (videos are skipped).", photos: [] },
        { headers: { "cache-control": "no-store" } },
      );
    }
    const payload = { ok: true, name: album.name, photos: album.photos, format: link.kind };
    cache.set(key, { at: Date.now(), payload });
    return Response.json(payload, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load that album.";
    return Response.json({ ok: false, error: message, photos: [] }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
