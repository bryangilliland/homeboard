import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOSTS = new Set(["localhost", "localhost.localdomain", "metadata.google.internal"]);

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inCidr(ip: string, cidr: string): boolean {
  const [base, bitsRaw] = cidr.split("/");
  const bits = Number(bitsRaw);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

export function isPrivateIp(ip: string): boolean {
  const mapped = ip.toLowerCase().startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(mapped) === 4) {
    return (
      inCidr(mapped, "0.0.0.0/8") ||
      inCidr(mapped, "10.0.0.0/8") ||
      inCidr(mapped, "100.64.0.0/10") ||
      inCidr(mapped, "127.0.0.0/8") ||
      inCidr(mapped, "169.254.0.0/16") ||
      inCidr(mapped, "172.16.0.0/12") ||
      inCidr(mapped, "192.168.0.0/16") ||
      inCidr(mapped, "224.0.0.0/4") ||
      mapped === "255.255.255.255"
    );
  }
  const v6 = mapped.toLowerCase();
  return (
    v6 === "::1" ||
    v6 === "::" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe80:") ||
    v6.startsWith("ff")
  );
}

export function normalizeCalendarUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.toLowerCase().startsWith("webcal://")) {
    return "https://" + trimmed.slice("webcal://".length);
  }
  if (trimmed.toLowerCase().startsWith("webcals://")) {
    return "https://" + trimmed.slice("webcals://".length);
  }
  return trimmed;
}

export async function assertPublicHttpsUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Enter a valid HTTPS calendar URL.");
  }
  if (url.protocol !== "https:") {
    throw new Error("Only HTTPS calendar links are allowed.");
  }
  if (url.username || url.password) {
    throw new Error("Calendar links cannot include credentials.");
  }
  const host = url.hostname.replace(/\.$/, "").toLowerCase();
  if (!host || BLOCKED_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("That host is not allowed.");
  }
  if (isIP(host)) {
    if (isPrivateIp(host) || inCidr(host, "198.18.0.0/15")) {
      throw new Error("Private or local addresses are blocked.");
    }
    return url;
  }
  const records = await lookup(host, { all: true, verbatim: true });
  if (!records.length) throw new Error("Could not resolve that host.");
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error("Private or local addresses are blocked.");
    }
  }
  return url;
}

export async function fetchPublicHttps(
  raw: string,
  options: { timeoutMs?: number; maxBytes?: number; accept?: string } = {},
): Promise<{ url: string; status: number; contentType: string; body: Buffer }> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxBytes = options.maxBytes ?? 2_000_000;
  let current = raw;
  for (let hop = 0; hop < 5; hop++) {
    const url = await assertPublicHttpsUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: options.accept ?? "*/*",
          "User-Agent": "HomeBoard/1.0 (calendar proxy)",
        },
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) throw new Error("Redirect missing a location.");
        current = new URL(location, url).toString();
        continue;
      }
      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.length > maxBytes) throw new Error("Remote file is too large.");
      return {
        url: url.toString(),
        status: response.status,
        contentType: response.headers.get("content-type") ?? "",
        body: buf,
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Too many redirects.");
}
