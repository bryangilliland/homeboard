import { NextRequest } from "next/server";
import { DEFAULT_LOCATION } from "@/lib/defaults";
import type { LocationSetting } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function geocodeZip(zip: string): Promise<LocationSetting | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch("https://api.zippopotam.us/us/" + zip, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "HomeBoard/1.0" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      places?: { "place name"?: string; latitude?: string; longitude?: string; "state abbreviation"?: string }[];
    };
    const place = data.places?.[0];
    if (!place?.latitude || !place.longitude) return null;
    const city = place["place name"] || "ZIP " + zip;
    const state = place["state abbreviation"] || "";
    return {
      query: zip,
      name: state ? city + ", " + state : city,
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      timezone: "America/Chicago",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function geocodeName(query: string): Promise<LocationSetting | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url =
      "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(query) +
      "&count=1&language=en&format=json";
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "HomeBoard/1.0" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: {
        name?: string;
        latitude?: number;
        longitude?: number;
        admin1?: string;
        country_code?: string;
        timezone?: string;
      }[];
    };
    const hit = data.results?.[0];
    if (!hit || hit.latitude == null || hit.longitude == null) return null;
    const region = hit.admin1 ? ", " + hit.admin1 : hit.country_code ? ", " + hit.country_code : "";
    return {
      query,
      name: (hit.name || query) + region,
      latitude: hit.latitude,
      longitude: hit.longitude,
      timezone: hit.timezone || "auto",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 80);
  if (!q) return Response.json(DEFAULT_LOCATION);
  if (/^\d{5}$/.test(q)) {
    const zip = await geocodeZip(q);
    if (zip) return Response.json(zip);
  }
  const named = await geocodeName(q);
  if (named) return Response.json(named);
  return Response.json({ error: "Could not find that city or ZIP." }, { status: 404 });
}
