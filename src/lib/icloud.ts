const LEGACY_TOKEN_RE = /^[A-Za-z0-9_-]{6,128}$/;
const BARE_TOKEN_RE = /^[A-Za-z0-9]{6,128}$/;
const HOST_RE = /^p\d+-sharedstreams\.icloud\.com$/i;
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export interface AlbumPhoto {
  src: string;
  caption: string;
  when: string;
  alt: string;
}

export type AlbumLink =
  | { kind: "legacy"; token: string }
  | { kind: "cloudkit"; token: string }
  | { kind: "icloud-link" }
  | { kind: "invalid" };

export const ICLOUD_LINK_MESSAGE =
  "That looks like an iCloud Link (share.icloud.com), which is a temporary download link HomeBoard can't read. " +
  "Open the Shared Album in Photos, turn on \"Public Website\", and paste that link instead. It looks like " +
  "https://www.icloud.com/sharedalbum/#… or https://photos.icloud.com/shared/album/…";

export const INVALID_LINK_MESSAGE =
  "That doesn't look like an iCloud Shared Album link. Paste the album's Public Website link, such as " +
  "https://www.icloud.com/sharedalbum/#… or https://photos.icloud.com/shared/album/…";

function base62ToInt(value: string): number {
  let n = 0;
  for (const ch of value) {
    const i = BASE62.indexOf(ch);
    if (i < 0) return 0;
    n = n * 62 + i;
  }
  return n;
}

function cleanToken(raw: string): string {
  let t = raw.trim();
  try {
    t = decodeURIComponent(t);
  } catch {
    // keep as-is
  }
  return t.split(";")[0].split("?")[0].split("&")[0].replace(/\/+$/, "").trim();
}

/** Classify a pasted iCloud link (legacy shared album, new CloudKit shared album, or iCloud Link). */
export function parseAlbumLink(raw: string): AlbumLink {
  let value = (raw || "").trim();
  if (!value) return { kind: "invalid" };
  // Allow pasted share text such as: Check out my album https://www.icloud.com/sharedalbum/#B0…
  const embedded = value.match(/https?:\/\/[^\s"'<>]+/i) || value.match(/(?:[a-z0-9-]+\.)*icloud\.com\/[^\s"'<>]+/i);
  if (embedded) value = embedded[0];
  if (BARE_TOKEN_RE.test(value)) return { kind: "legacy", token: value };

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
  } catch {
    return { kind: "invalid" };
  }
  const host = url.hostname.toLowerCase();
  if (!/(^|\.)icloud\.com$/.test(host)) return { kind: "invalid" };
  const path = url.pathname;
  const hash = url.hash.replace(/^#/, "");

  if (host === "share.icloud.com" || /icloudlinks/i.test(hash) || /icloudlinks/i.test(path)) {
    return { kind: "icloud-link" };
  }

  // New CloudKit shared albums (current Photos apps): photos.icloud.com/shared/album/TOKEN
  const ck = path.match(/\/shared\/album\/([^/?#]+)/i);
  if (ck) {
    const token = cleanToken(ck[1]);
    return LEGACY_TOKEN_RE.test(token) ? { kind: "cloudkit", token } : { kind: "invalid" };
  }

  if (/sharedalbum/i.test(path) || /sharedalbum/i.test(hash)) {
    if (hash) {
      const token = cleanToken(hash.replace(/^\/?sharedalbum\/?/i, ""));
      if (LEGACY_TOKEN_RE.test(token)) return { kind: "legacy", token };
    }
    const parts = path.split("/").filter(Boolean);
    const last = cleanToken(parts[parts.length - 1] ?? "");
    if (LEGACY_TOKEN_RE.test(last) && !/^sharedalbum$/i.test(last) && !/^[a-z]{2}(-[a-z]{2})?$/i.test(last)) {
      return { kind: "legacy", token: last };
    }
    return { kind: "invalid" };
  }

  // share.icloud.com redirects land on www.icloud.com/photos/#TOKEN (an iCloud Link).
  if (/^\/?photos\/?$/i.test(path) && hash && !hash.startsWith("/")) return { kind: "icloud-link" };
  return { kind: "invalid" };
}

/** Back-compat helper: returns a legacy token or null. */
export function extractAlbumToken(raw: string): string | null {
  const link = parseAlbumLink(raw);
  return link.kind === "legacy" ? link.token : null;
}

function partitionFromToken(token: string): string {
  const n = token[0] === "A" ? base62ToInt(token[1] ?? "0") : base62ToInt(token.slice(1, 3));
  return n < 10 ? "0" + n : String(n);
}

async function applePost(
  url: string,
  body: unknown,
): Promise<{ status: number; json: Record<string, unknown>; headerHost: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: "POST",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "Content-Type": "text/plain",
        Origin: "https://www.icloud.com",
        Referer: "https://www.icloud.com/",
        "User-Agent": "HomeBoard/1.0 (shared album)",
      },
      body: JSON.stringify(body),
    });
    let json: Record<string, unknown> = {};
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = {};
    }
    return { status: res.status, json, headerHost: res.headers.get("x-apple-mme-host") };
  } finally {
    clearTimeout(timer);
  }
}

function redirectHost(json: Record<string, unknown>, headerHost: string | null): string | null {
  let host: unknown = headerHost;
  if (typeof host !== "string" || !host) {
    const key = Object.keys(json).find((k) => k.toLowerCase() === "x-apple-mme-host");
    host = key ? json[key] : null;
  }
  if (typeof host !== "string") return null;
  let clean: string = host;
  clean = clean.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  if (!HOST_RE.test(clean)) return null;
  return clean.toLowerCase();
}

async function postWithRedirect(
  host: string,
  token: string,
  path: "webstream" | "webasseturls",
  body: unknown,
): Promise<{ host: string; json: Record<string, unknown> }> {
  if (!HOST_RE.test(host)) throw new Error("Unexpected iCloud host.");
  const first = await applePost("https://" + host + "/" + token + "/sharedstreams/" + path, body);
  if (first.status === 330 || (first.status >= 300 && first.status < 400)) {
    const next = redirectHost(first.json, first.headerHost);
    if (!next) throw new Error("iCloud redirect was incomplete.");
    const second = await applePost("https://" + next + "/" + token + "/sharedstreams/" + path, body);
    if (second.status !== 200) throw new Error("iCloud couldn't open that album (HTTP " + second.status + ").");
    return { host: next, json: second.json };
  }
  if (first.status === 404 || first.status === 401 || first.status === 403) {
    throw new Error("iCloud couldn't find that Shared Album. Make sure \"Public Website\" is still turned on for it.");
  }
  if (first.status !== 200) throw new Error("iCloud album request failed (HTTP " + first.status + ").");
  return { host, json: first.json };
}

function isAppleContentHost(hostName: string): boolean {
  return /(^|\.)(icloud-content\.com|icloud\.com|cdn-apple\.com)$/i.test(hostName);
}

/** Pick a web-friendly derivative: prefer a large one up to ~2560px, never a tiny thumbnail when bigger exists. */
function pickDerivative(photo: Record<string, unknown>): { checksum: string; width: number } | null {
  const derivatives = photo.derivatives;
  if (!derivatives || typeof derivatives !== "object") return null;
  const list: { checksum: string; width: number }[] = [];
  for (const value of Object.values(derivatives as Record<string, Record<string, unknown>>)) {
    const checksum = typeof value.checksum === "string" ? value.checksum : "";
    const width = Number(value.width ?? 0);
    if (!checksum) continue;
    list.push({ checksum, width });
  }
  if (!list.length) return null;
  list.sort((a, b) => b.width - a.width);
  const capped = list.find((d) => d.width <= 2560 && d.width >= 800);
  return capped ?? list.find((d) => d.width >= 800) ?? list[0];
}

async function loadLegacyAlbum(token: string): Promise<{ name: string; photos: AlbumPhoto[] }> {
  if (!LEGACY_TOKEN_RE.test(token)) throw new Error(INVALID_LINK_MESSAGE);
  const startHost = "p" + partitionFromToken(token) + "-sharedstreams.icloud.com";
  const stream = await postWithRedirect(startHost, token, "webstream", { streamCtag: null });
  const photosRaw = Array.isArray(stream.json.photos) ? (stream.json.photos as Record<string, unknown>[]) : [];
  const images = photosRaw.filter((p) => p.mediaAssetType !== "video").slice(0, 60);
  const guidToPhoto = new Map<string, Record<string, unknown>>();
  const guids: string[] = [];
  for (const photo of images) {
    const guid = typeof photo.photoGuid === "string" ? photo.photoGuid : "";
    if (!guid) continue;
    guidToPhoto.set(guid, photo);
    guids.push(guid);
  }
  const name = String(stream.json.streamName ?? "Shared Album");
  if (!guids.length) return { name, photos: [] };
  const assets = await postWithRedirect(stream.host, token, "webasseturls", { photoGuids: guids });
  const locations = (assets.json.locations ?? {}) as Record<string, { scheme?: string; hosts?: string[] }>;
  const items = (assets.json.items ?? {}) as Record<string, { url_location?: string; url_path?: string }>;
  const photos: AlbumPhoto[] = [];
  for (const guid of guids) {
    const photo = guidToPhoto.get(guid);
    if (!photo) continue;
    const derivative = pickDerivative(photo);
    if (!derivative) continue;
    const item = items[derivative.checksum];
    if (!item?.url_location || !item.url_path) continue;
    const loc = locations[item.url_location];
    const hostName = loc?.hosts?.[0] || item.url_location;
    if (!isAppleContentHost(hostName)) continue;
    const caption = typeof photo.caption === "string" && photo.caption.trim() ? photo.caption.trim() : "Shared album photo";
    const created = typeof photo.dateCreated === "string" ? photo.dateCreated.slice(0, 10) : "Shared album";
    photos.push({ src: "https://" + hostName + item.url_path, caption, when: created, alt: caption });
  }
  return { name, photos };
}

// --- New CloudKit shared albums: https://photos.icloud.com/shared/album/TOKEN ---

const CK_HOST = "https://ckdatabasews.icloud.com";
const CK_PARAMS = "clientBuildNumber=2620BuildBeta48&clientMasteringNumber=2620BuildBeta48";
const CK_RECORD_TYPE = "CPLAssetAndMasterByAssetDateWithoutHiddenOrDeleted";

async function ckPost(url: string, body: unknown): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "text/plain", Origin: "https://www.icloud.com", Referer: "https://www.icloud.com/" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("iCloud album request failed (HTTP " + res.status + ").");
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

type CKField = { value?: unknown; type?: string };
type CKRecord = { recordName?: string; recordType?: string; fields?: Record<string, CKField> };

function fieldString(fields: Record<string, CKField>, key: string): string {
  const v = fields[key]?.value;
  return typeof v === "string" ? v : "";
}

function fieldNumber(fields: Record<string, CKField>, key: string): number {
  const v = fields[key]?.value;
  return typeof v === "number" ? v : Number(v ?? 0) || 0;
}

function pickCloudKitJpeg(fields: Record<string, CKField>): string | null {
  const candidates: { url: string; width: number }[] = [];
  for (const key of Object.keys(fields)) {
    if (!/^res.*Res$/.test(key) || /Vid/i.test(key)) continue;
    const v = fields[key]?.value as { downloadURL?: string } | undefined;
    const url = v && typeof v.downloadURL === "string" ? v.downloadURL : "";
    if (!url) continue;
    const fileType = fieldString(fields, key.replace(/Res$/, "FileType")).toLowerCase();
    if (fileType && !fileType.includes("jpeg") && !fileType.includes("jpg") && !fileType.includes("png")) continue;
    if (!fileType && !/JPEG/i.test(key)) continue;
    candidates.push({ url, width: fieldNumber(fields, key.replace(/Res$/, "Width")) });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.width - a.width);
  const pick = candidates.find((c) => c.width <= 2560 && c.width >= 800) ?? candidates.find((c) => c.width >= 800) ?? candidates[0];
  // Replace the filename placeholder so the CDN serves image/jpeg instead of octet-stream.
  return pick.url.replace(/\$\{f\}|%24%7Bf%7D/gi, "photo.jpg");
}

function decodeFilename(fields: Record<string, CKField>): string {
  const enc = fieldString(fields, "filenameEnc");
  if (!enc) return "";
  try {
    return atob(enc);
  } catch {
    return "";
  }
}

async function loadCloudKitAlbum(token: string): Promise<{ name: string; photos: AlbumPhoto[] }> {
  if (!LEGACY_TOKEN_RE.test(token)) throw new Error(INVALID_LINK_MESSAGE);
  const resolved = await ckPost(CK_HOST + "/database/1/com.apple.photos.cloud/production/public/records/resolve?" + CK_PARAMS, {
    shortGUIDs: [{ value: token }],
  });
  const results = Array.isArray(resolved.results) ? (resolved.results as Record<string, unknown>[]) : [];
  const r0 = results[0];
  const zone = r0?.zoneID as Record<string, unknown> | undefined;
  const access = r0?.anonymousPublicAccess as Record<string, unknown> | undefined;
  if (!r0 || !zone || !access || typeof access.token !== "string") {
    throw new Error("iCloud couldn't open that Shared Album. Make sure its public link is still turned on.");
  }
  const share = r0.share as { fields?: Record<string, CKField> } | undefined;
  const title = share?.fields ? fieldString(share.fields, "cloudkit.title") : "";
  let partition = typeof access.databasePartition === "string" && access.databasePartition ? access.databasePartition : CK_HOST;
  partition = partition.replace(/:443$/, "");
  if (!/^https:\/\//i.test(partition)) partition = "https://" + partition;
  const partHost = new URL(partition).hostname;
  if (!/(^|\.)icloud\.com$/i.test(partHost)) throw new Error("Unexpected iCloud host.");

  const queryUrl =
    partition +
    "/database/1/com.apple.photos.cloud/production/shared/records/query?" +
    CK_PARAMS +
    "&publicAccessAuthToken=" +
    encodeURIComponent(access.token);

  const masters: CKRecord[] = [];
  const assetDates = new Map<string, number>();
  let marker: string | null = null;
  for (let page = 0; page < 6; page++) {
    const body: Record<string, unknown> = {
      query: {
        recordType: CK_RECORD_TYPE,
        filterBy: [{ fieldName: "direction", comparator: "EQUALS", fieldValue: { value: "DESCENDING", type: "STRING" } }],
      },
      zoneID: zone,
      resultsLimit: 200,
    };
    if (marker) body.continuationMarker = marker;
    let res: Record<string, unknown>;
    try {
      res = await ckPost(queryUrl, body);
    } catch (error) {
      if (masters.length) break;
      throw error;
    }
    const records = Array.isArray(res.records) ? (res.records as CKRecord[]) : [];
    for (const rec of records) {
      if (rec.recordType === "CPLMaster") masters.push(rec);
      if (rec.recordType === "CPLAsset" && rec.fields) {
        const masterRef = rec.fields.masterRef?.value as { recordName?: string } | undefined;
        const date = fieldNumber(rec.fields, "assetDate");
        if (masterRef?.recordName && date) assetDates.set(masterRef.recordName, date);
      }
    }
    marker = typeof res.continuationMarker === "string" && res.continuationMarker ? res.continuationMarker : null;
    if (!marker || masters.length >= 60) break;
  }

  const photos: AlbumPhoto[] = [];
  for (const rec of masters) {
    const fields = rec.fields;
    if (!fields) continue;
    const itemType = fieldString(fields, "itemType").toLowerCase();
    if (itemType.includes("movie") || itemType.includes("video")) continue;
    const src = pickCloudKitJpeg(fields);
    if (!src) continue;
    let hostName = "";
    try {
      hostName = new URL(src).hostname;
    } catch {
      continue;
    }
    if (!isAppleContentHost(hostName)) continue;
    const ts = assetDates.get(rec.recordName ?? "") || fieldNumber(fields, "originalCreationDate");
    const when = ts ? new Date(ts).toISOString().slice(0, 10) : "Shared album";
    const file = decodeFilename(fields);
    photos.push({ src, caption: "Shared album photo", when, alt: file ? "Shared album photo " + file : "Shared album photo" });
    if (photos.length >= 60) break;
  }
  return { name: title || "Shared Album", photos };
}

export async function loadAlbumFromLink(raw: string): Promise<{ name: string; photos: AlbumPhoto[] }> {
  const link = parseAlbumLink(raw);
  if (link.kind === "icloud-link") throw new Error(ICLOUD_LINK_MESSAGE);
  if (link.kind === "invalid") throw new Error(INVALID_LINK_MESSAGE);
  if (link.kind === "cloudkit") return loadCloudKitAlbum(link.token);
  return loadLegacyAlbum(link.token);
}

export async function loadSharedAlbum(token: string): Promise<{ name: string; photos: AlbumPhoto[] }> {
  return loadLegacyAlbum(token);
}
