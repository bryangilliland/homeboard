import * as ics from "../src/app/api/ics/route";
import * as album from "../src/app/api/icloud-album/route";
import * as news from "../src/app/api/news/route";
import * as weather from "../src/app/api/weather/route";
import * as radar from "../src/app/api/radar/route";
import * as geocode from "../src/app/api/geocode/route";
import * as youtube from "../src/app/api/youtube-live/route";
import * as photoProxy from "../src/app/api/photo-proxy/route";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

function asNext(request: Request) {
  const nextUrl = new URL(request.url);
  return { url: request.url, method: request.method, headers: request.headers, nextUrl };
}

const routes: Record<string, (request: Request) => Promise<Response>> = {
  "/api/ics": (r) => ics.GET(asNext(r) as never),
  "/api/icloud-album": (r) => album.GET(asNext(r) as never),
  "/api/news": () => news.GET(),
  "/api/weather": (r) => weather.GET(asNext(r) as never),
  "/api/radar": () => radar.GET(),
  "/api/geocode": (r) => geocode.GET(asNext(r) as never),
  "/api/youtube-live": (r) => youtube.GET(asNext(r) as never),
  "/api/yt-live": (r) => youtube.GET(asNext(r) as never),
  "/api/photo-proxy": (r) => photoProxy.GET(asNext(r) as never),
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    let path = url.pathname;
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
    const handler = routes[path];
    if (handler) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return Response.json({ error: "Method not allowed." }, { status: 405, headers: { allow: "GET, HEAD" } });
      }
      try {
        return await handler(request);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unexpected error.";
        return Response.json({ error: message }, { status: 500 });
      }
    }
    if (path.startsWith("/api/")) {
      return Response.json({ error: "Not found." }, { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
};
