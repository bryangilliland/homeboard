const TYPES = new Set(["playlist", "album", "artist", "track", "show", "episode"]);
const ID = /^[A-Za-z0-9]{10,40}$/;

export interface SpotifyEmbed {
  type: string;
  id: string;
  embedUrl: string;
}

export const SPOTIFY_PRESETS = [
  { id: "chill", name: "Chill", url: "https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6" },
  { id: "country", name: "Country", url: "https://open.spotify.com/playlist/37i9dQZF1DX1lVhptIYRda" },
] as const;

export const DEFAULT_SPOTIFY_URL = SPOTIFY_PRESETS[0].url;

function embed(type: string, id: string): SpotifyEmbed {
  return {
    type,
    id,
    embedUrl: "https://open.spotify.com/embed/" + type + "/" + id + "?utm_source=generator&theme=0",
  };
}

export function parseSpotifyLink(raw: string): SpotifyEmbed | null {
  const value = raw.trim();
  if (!value) return null;
  const uri = value.match(/^spotify:(playlist|album|artist|track|show|episode):([A-Za-z0-9]+)$/i);
  if (uri && ID.test(uri[2])) return embed(uri[1].toLowerCase(), uri[2]);
  try {
    const url = new URL(value.startsWith("http") ? value : "https://" + value);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "open.spotify.com" && host !== "spotify.com" && host !== "play.spotify.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const typeIndex = parts.findIndex((part) => TYPES.has(part.toLowerCase()));
    if (typeIndex < 0 || !parts[typeIndex + 1]) return null;
    const type = parts[typeIndex].toLowerCase();
    const id = parts[typeIndex + 1].split("?")[0];
    if (!ID.test(id)) return null;
    return embed(type, id);
  } catch {
    return null;
  }
}
