// Worker-compatible port of src/lib/ssrf.ts.
// node:dns lookup -> DNS-over-HTTPS (cloudflare-dns.com); node:net isIP -> local implementation; Buffer -> Uint8Array.

const BLOCKED_HOSTS = new Set(["localhost", "localhost.localdomain", "metadata.google.internal"]);

function isIP(value: string): number {
  if (/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(value)) {
    return value.split(".").every((p) => Number(p) <= 255 && String(Number(p)) === p) ? 4 : 0;
  }
  if (value.includes(":")) {
    try {
      // URL parser validates IPv6 literals.
      const u = new URL("http://[" + value.replace(/^\[|\]$/g, "") + "]/");
      return u.hostname.startsWith("[") ? 6 : 0;
    } catch {
      return 0;
    }
  }
  return 0;
}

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

async function dohQuery(host: string, type: "A" | "AAAA"): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(
      "https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(host) + "&type=" + type,
      { headers: { Accept: "application/dns-json" }, signal: controller.signal },
    );
    if (!res.ok) throw new Error("dns " + res.status);
    const data = (await res.json()) as { Status?: number; Answer?: { type: number; data: string }[] };
    if (data.Status === 3) return []; // NXDOMAIN
    if (data.Status !== 0 && data.Status !== undefined) throw new Error("dns status " + data.Status);
    const want = type === "A" ? 1 : 28;
    return (data.Answer ?? []).filter((a) => a.type === want).map((a) => a.data);
  } finally {
    clearTimeout(timer);
  }
}

async function lookup(host: string): Promise<{ address: string }[]> {
  const [a, aaaa] = await Promise.all([dohQuery(host, "A"), dohQuery(host, "AAAA")]);
  return [...a, ...aaaa].map((address) => ({ address }));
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
  let records: { address: string }[];
  try {
    records = await lookup(host);
  } catch {
    throw new Error("Could not resolve that host.");
  }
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
): Promise<{ url: string; status: number; contentType: string; body: Uint8Array & { toString(enc?: string): string } }> {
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
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > maxBytes) throw new Error("Remote file is too large.");
      const body = bytes as Uint8Array & { toString(enc?: string): string };
      // ics route calls body.toString("utf8") like a Node Buffer.
      (body as unknown as { toString: (enc?: string) => string }).toString = () => new TextDecoder("utf-8").decode(bytes);
      return {
        url: url.toString(),
        status: response.status,
        contentType: response.headers.get("content-type") ?? "",
        body,
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Too many redirects.");
}
