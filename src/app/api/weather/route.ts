import { NextRequest } from "next/server";
import { DEFAULT_LOCATION } from "@/lib/defaults";
import { loadWeather, parseCoord } from "@/lib/weather";
import type { LocationSetting } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; payload: unknown }>();
const TTL = 10 * 60 * 1000;

export async function GET(request: NextRequest) {
  const lat = parseCoord(request.nextUrl.searchParams.get("lat"), DEFAULT_LOCATION.latitude, -90, 90);
  const lon = parseCoord(request.nextUrl.searchParams.get("lon"), DEFAULT_LOCATION.longitude, -180, 180);
  const name = (request.nextUrl.searchParams.get("name") || DEFAULT_LOCATION.name).slice(0, 80);
  const timezone = (request.nextUrl.searchParams.get("tz") || DEFAULT_LOCATION.timezone).slice(0, 60);
  const location: LocationSetting = {
    query: name,
    name,
    latitude: lat,
    longitude: lon,
    timezone,
  };
  const key = lat.toFixed(3) + "," + lon.toFixed(3);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < TTL) {
    return Response.json(cached.payload, { headers: { "cache-control": "no-store" } });
  }
  const payload = await loadWeather(location);
  cache.set(key, { at: Date.now(), payload });
  return Response.json(payload, { headers: { "cache-control": "no-store" } });
}
