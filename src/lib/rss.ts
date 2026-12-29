import type { Headline, Topic } from "./types";

function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rdquo;/g, "”")
    .replace(/&ldquo;/g, "“")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function firstTag(block: string, tag: string): string {
  const m = block.match(new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">", "i"));
  return m ? decode(m[1]) : "";
}

export function parseFeed(xml: string, topic: Exclude<Topic, "All">, source: string): Headline[] {
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s\S]*?<\/entry>/gi) ?? [];
  const out: Headline[] = [];
  for (const block of blocks) {
    const title = firstTag(block, "title");
    if (!title || title.length < 8) continue;
    if (/\b(19|20)\d{2}\s*[–-]\s*(?:[A-Z][a-z]{2}\.?\s+)?\d{1,2},\s*(19|20)\d{2}\b/.test(title)) continue;
    if (/obituar/i.test(title)) continue;
    out.push({ topic, text: title, source });
    if (out.length >= 8) break;
  }
  return out;
}

export const NEWS_FEEDS: { topic: Exclude<Topic, "All">; source: string; url: string }[] = [
  { topic: "Markets", source: "MarketWatch", url: "https://feeds.marketwatch.com/marketwatch/topstories/" },
  { topic: "Markets", source: "CNBC", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114" },
  { topic: "Markets", source: "Bloomberg", url: "https://feeds.bloomberg.com/markets/news.rss" },
  { topic: "Markets", source: "Yahoo Finance", url: "https://feeds.finance.yahoo.com/rss/2.0/headline?s=^GSPC&region=US&lang=en-US" },
  { topic: "Tech", source: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
  { topic: "Tech", source: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" },
  { topic: "Tech", source: "TechCrunch", url: "https://techcrunch.com/feed/" },
  { topic: "Local", source: "Fort Worth Report", url: "https://fortworthreport.org/feed/" },
  { topic: "Local", source: "KERA", url: "https://www.kera.org/feed/" },
  { topic: "Local", source: "NBC 5 DFW", url: "https://www.nbcdfw.com/?rss=y" },
  { topic: "Local", source: "WFAA", url: "https://www.wfaa.com/feeds/syndication/rss/news" },
];
