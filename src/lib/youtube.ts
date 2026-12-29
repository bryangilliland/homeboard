const VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;
const CHANNEL_ID = /^UC[\w-]{22}$/;

export function parseYoutubeInput(raw: string): { videoId?: string; channelId?: string } {
  const value = raw.trim();
  if (!value) return {};
  if (VIDEO_ID.test(value)) return { videoId: value };
  if (CHANNEL_ID.test(value)) return { channelId: value };
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      if (id && VIDEO_ID.test(id)) return { videoId: id };
    }
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      const v = url.searchParams.get("v");
      if (v && VIDEO_ID.test(v)) return { videoId: v };
      const parts = url.pathname.split("/").filter(Boolean);
      if ((parts[0] === "embed" || parts[0] === "live" || parts[0] === "shorts") && parts[1] && VIDEO_ID.test(parts[1])) {
        return { videoId: parts[1] };
      }
      if (parts[0] === "channel" && parts[1] && CHANNEL_ID.test(parts[1])) return { channelId: parts[1] };
      const channelParam = url.searchParams.get("channel");
      if (channelParam && CHANNEL_ID.test(channelParam)) return { channelId: channelParam };
    }
  } catch {
    return {};
  }
  return {};
}

export function embedUrl(videoId: string): string {
  const params = new URLSearchParams({
    autoplay: "1",
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });
  return "https://www.youtube-nocookie.com/embed/" + videoId + "?" + params.toString();
}
