import { Readable } from "node:stream";
import { after, NextRequest, NextResponse } from "next/server";
import { request, type Dispatcher } from "undici";
import { checkTarget, normalizeUrl, safeAgent } from "@/lib/proxy-guard";
import { isBlocked, isCacheable, licenseForUrl } from "@/lib/catalog-server";
import { bookKey, cachedUrl, putBook, r2Enabled } from "@/lib/r2";

export const runtime = "nodejs";
// Slow sources and archive copies can take minutes; the R2 upload also runs inside this window
export const maxDuration = 300;

const MAX_BYTES = 150 * 1024 * 1024;
const MAX_REDIRECTS = 5;

const ACCEPT = "application/pdf,application/epub+zip,*/*";
// Always identify as Mathesis with a contact address; a site that refuses us gets the archive fallback, not a disguise.
const HONEST = { "user-agent": "Mozilla/5.0 (compatible; Mathesis/1.0; free reading app; info@myscaleloft.com)", accept: ACCEPT };

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

type Fetched = { res: Dispatcher.ResponseData; target: URL } | { error: string; status: number };

// undici's request() rather than fetch(): fetch adds `sec-fetch-mode: cors`, which web.archive.org answers with 429
async function fetchFollowing(start: URL, headers: Record<string, string>): Promise<Fetched> {
  let target = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    target = normalizeUrl(target);
    const problem = checkTarget(target);
    if (problem) return { error: problem, status: 400 };
    let res: Dispatcher.ResponseData;
    try {
      res = await request(target, { dispatcher: safeAgent, headers });
    } catch {
      return { error: "Could not reach the source site", status: 502 };
    }
    const location = header(res, "location");
    if (res.statusCode >= 300 && res.statusCode < 400 && location) {
      await res.body.dump();
      try {
        target = new URL(location, target);
      } catch {
        return { error: "Bad redirect", status: 502 };
      }
      continue;
    }
    return { res, target };
  }
  return { error: "Too many redirects", status: 502 };
}

const ok = (f: Fetched): boolean => "res" in f && f.res.statusCode >= 200 && f.res.statusCode < 300;

/** Closest Wayback Machine copy of `url`, as a raw-file URL (`id_` skips the archive's page wrapper). */
async function archivedCopy(url: URL): Promise<URL | null> {
  try {
    const api = new URL("https://archive.org/wayback/available");
    api.searchParams.set("url", url.toString());
    const res = await request(api, { dispatcher: safeAgent, headers: HONEST });
    if (res.statusCode !== 200) {
      await res.body.dump();
      return null;
    }
    const data = (await res.body.json()) as { archived_snapshots?: { closest?: { available?: boolean; status?: string; timestamp?: string } } };
    const snap = data.archived_snapshots?.closest;
    if (!snap?.available || snap.status !== "200" || !snap.timestamp) return null;
    return new URL(`https://web.archive.org/web/${snap.timestamp}id_/${url}`);
  } catch {
    return null;
  }
}

type Route = { target: URL; fromArchive: boolean; expires: number };
// The reader asks for many byte ranges of one book; remembering what worked skips failed attempts and the archive lookup.
const routes = new Map<string, Route>();
const ROUTE_TTL = 10 * 60 * 1000;

async function resolveSource(original: URL, extra: Record<string, string>): Promise<{ got: Fetched; fromArchive: boolean }> {
  const known = routes.get(original.href);
  if (known && known.expires > Date.now()) {
    const got = await fetchFollowing(known.target, { ...HONEST, ...extra });
    if (ok(got)) return { got, fromArchive: known.fromArchive };
    if ("res" in got) await got.res.body.dump();
    routes.delete(original.href);
  }

  // the source first; if it fails or refuses us, the Wayback Machine's copy
  let got = await fetchFollowing(original, { ...HONEST, ...extra });
  let fromArchive = false;
  if (!ok(got) && original.hostname !== "web.archive.org") {
    const snapshot = await archivedCopy(original);
    if (snapshot) {
      const archived = await fetchFollowing(snapshot, { ...HONEST, ...extra });
      if (ok(archived)) {
        if ("res" in got) await got.res.body.dump();
        got = archived;
        fromArchive = true;
      } else if ("res" in archived) await archived.res.body.dump();
    }
  }
  if ("res" in got && ok(got)) {
    if (routes.size > 500) routes.clear();
    routes.set(original.href, { target: got.target, fromArchive, expires: Date.now() + ROUTE_TTL });
  }
  return { got, fromArchive };
}

export async function GET(req: NextRequest) {
  // Only our own pages may use this endpoint (stops it being used as a free open proxy)
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return fail(403, "Forbidden");

  const raw = req.nextUrl.searchParams.get("url");
  if (!raw) return fail(400, "Missing url");
  let original: URL;
  try {
    original = new URL(raw);
  } catch {
    return fail(400, "Invalid url");
  }
  const problem = checkTarget(original);
  if (problem) return fail(400, problem);
  if (isBlocked(original.href)) return fail(410, "This book was removed at the rights holder's request");

  // A shared copy is only ever stored for books whose license allows redistribution
  const cacheable = r2Enabled() && isCacheable(licenseForUrl(original.href));

  // mode=locate: where the shared copy lives (if any); mode=stream: always answer from this origin, so the
  // PDF reader's range requests never switch origin mid-book (pdf.js rejects that)
  const mode = req.nextUrl.searchParams.get("mode");
  const key = bookKey(original.href);
  if (mode === "locate") {
    return NextResponse.json({ url: cacheable ? await cachedUrl(key) : null }, { headers: { "Cache-Control": "no-store" } });
  }
  if (cacheable && mode !== "stream") {
    const hit = await cachedUrl(key);
    if (hit) return NextResponse.redirect(hit, { status: 302, headers: { "Cache-Control": "private, max-age=3600" } });
  }

  const rangeHeader = req.headers.get("range");
  const range = rangeHeader && /^bytes=\d+-\d*$/.test(rangeHeader) ? rangeHeader : null;
  const { got, fromArchive } = await resolveSource(original, range ? { range } : {});
  if (!("res" in got)) return fail(got.status, got.error);
  const { res, target } = got;
  if (range && res.statusCode === 200) {
    await res.body.dump();
    return fail(502, "The source site does not support partial downloads");
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    await res.body.dump();
    if (res.statusCode === 429) return fail(429, "The source site is busy right now, try again in a minute");
    return fail(res.statusCode === 404 ? 404 : 502, `Source answered ${res.statusCode}`);
  }

  const upstreamType = (header(res, "content-type") ?? "").toLowerCase();
  const path = (fromArchive ? original : target).pathname.toLowerCase();
  let type: string | null = null;
  if (upstreamType.includes("pdf") || path.endsWith(".pdf")) type = "application/pdf";
  else if (upstreamType.includes("epub") || path.endsWith(".epub")) type = "application/epub+zip";
  if (!type || upstreamType.includes("text/html")) {
    await res.body.dump();
    return fail(415, "This link is a web page, not a PDF or EPUB file");
  }

  const length = Number(header(res, "content-length")) || 0;
  if (length > MAX_BYTES) {
    await res.body.dump();
    return fail(413, "File is too large to open in the app");
  }

  let seen = 0;
  const limit = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > MAX_BYTES) controller.error(new Error("Too large"));
      else controller.enqueue(chunk);
    },
  });

  const headers = new Headers({
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
    "Cache-Control": "private, max-age=3600",
    "X-Book-Source": fromArchive ? "archive" : "origin",
  });
  if (length) headers.set("Content-Length", String(length));
  if (length && header(res, "accept-ranges") === "bytes" && !header(res, "content-encoding")) headers.set("Accept-Ranges", "bytes");
  const body = (Readable.toWeb(res.body) as ReadableStream<Uint8Array>).pipeThrough(limit);
  if (res.statusCode === 206) {
    const contentRange = header(res, "content-range");
    if (contentRange) headers.set("Content-Range", contentRange);
    return new Response(body, { status: 206, headers });
  }
  if (!cacheable) return new Response(body, { status: 200, headers });

  // The visitor gets the stream as it arrives; the copy is stored in R2 once complete so later visitors skip the source
  const [toClient, toCache] = body.tee();
  const upload = collect(toCache)
    .then((bytes) => putBook(key, bytes, type))
    .catch((e) => console.warn("[proxy] R2 cache skipped:", e instanceof Error ? e.message : e));
  after(() => upload);
  return new Response(toClient, { status: 200, headers });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

function header(res: Dispatcher.ResponseData, name: string): string | undefined {
  const v = res.headers[name];
  return Array.isArray(v) ? v[0] : v;
}
