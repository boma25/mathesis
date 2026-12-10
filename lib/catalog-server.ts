import "server-only";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import MiniSearch from "minisearch";
import { SE_SHELVES, slugify, topicLabel, type BrowseQuery } from "./catalog";
import type { RawBook, RawCatalog, SlimBook, Topic } from "./types";

type Catalog = {
  langs: string[];
  topics: Topic[];
  books: RawBook[];
  byId: Map<string, RawBook>;
  topicBySlug: Map<string, Topic>;
};

let cached: Catalog | undefined;
let mini: MiniSearch<RawBook> | undefined;

export function getCatalog(): Catalog {
  if (cached) return cached;
  const raw = JSON.parse(readFileSync(join(process.cwd(), "data", "catalog.json"), "utf8")) as RawCatalog;
  const used = new Set<string>();
  const topics: Topic[] = raw.topics.map((t, idx) => {
    let slug = `${t.l}-${slugify(t.p ? `${t.p} ${t.n}` : t.n)}`;
    if (used.has(slug)) slug += `-${t.g}`;
    while (used.has(slug)) slug += "-x";
    used.add(slug);
    return { ...t, idx, slug };
  });
  cached = {
    langs: raw.langs,
    topics,
    books: raw.books,
    byId: new Map(raw.books.map((b) => [b.i, b])),
    topicBySlug: new Map(topics.map((t) => [t.slug, t])),
  };
  return cached;
}

let licenses: Map<string, string> | undefined;

/** License recorded in the catalog for a source URL ("" when unknown or not a catalog book). */
export function licenseForUrl(url: string): string {
  licenses ??= new Map(getCatalog().books.map((b) => [b.u, b.s]));
  return licenses.get(url) ?? "";
}

/**
 * Whether a shared copy may be stored: open licenses that allow verbatim, non-commercial redistribution
 * with credit (every Creative Commons variant, GFDL/GPL, public domain). Everything else is only streamed.
 */
export const isCacheable = (license: string) => /^(cc[\s\-‑]|creative commons|gfdl|gpl|public domain|pd\b)/i.test(license.trim());

let blocked: { mtime: number; urls: Set<string> } | undefined;

/** Source URLs removed at the rights holder's request (data/blocked-urls.json, re-read when it changes). */
export function isBlocked(url: string): boolean {
  const file = join(process.cwd(), "data", "blocked-urls.json");
  const mtime = statSync(file).mtimeMs;
  if (blocked?.mtime !== mtime) blocked = { mtime, urls: new Set(JSON.parse(readFileSync(file, "utf8")) as string[]) };
  return blocked.urls.has(url);
}

function search(q: string): RawBook[] {
  const c = getCatalog();
  if (!mini) {
    mini = new MiniSearch<RawBook>({
      fields: ["t", "a"],
      idField: "i",
      searchOptions: { prefix: true, fuzzy: 0.15, boost: { t: 3 }, combineWith: "AND" },
    });
    mini.addAll(c.books);
  }
  return mini.search(q).map((r) => c.byId.get(r.id as string)!);
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseBrowseQuery(sp: Record<string, string | string[] | undefined> | URLSearchParams): BrowseQuery {
  const get = (k: string) => (sp instanceof URLSearchParams ? (sp.get(k) ?? "") : one(sp[k]));
  return { q: get("q").trim(), lang: get("lang") || "en", type: get("type") || "all", topic: get("topic"), fmt: get("fmt") || "all" };
}

export function queryBooks(query: BrowseQuery, offset: number, limit: number) {
  const c = getCatalog();
  const topic = c.topicBySlug.get(query.topic);
  const { lang, type, fmt } = query;
  const all = (query.q ? search(query.q) : c.books).filter((b) => {
    if (topic ? !b.c.includes(topic.idx) : b.b !== lang) return false;
    if (!topic && type !== "all" && !b.c.some((i) => c.topics[i].g === type)) return false;
    if (fmt === "readable") return !!b.r;
    if (fmt !== "all") return b.f.includes(fmt) || b.r === fmt;
    return true;
  });
  return { total: all.length, items: all.slice(offset, offset + limit), topic };
}

export function topicOptions(lang: string, type: string) {
  return getCatalog()
    .topics.filter((t) => t.l === lang && (type === "all" || t.g === type))
    .sort((a, b) => topicLabel(a).localeCompare(topicLabel(b)));
}

export function seShelves(): Topic[] {
  const { topics } = getCatalog();
  return SE_SHELVES.map((name) => topics.find((t) => t.l === "en" && t.g === "subject" && !t.p && t.n === name)).filter(
    (t): t is Topic => !!t,
  );
}

export function starterBooks(): RawBook[] {
  const wanted = new Set(seShelves().slice(0, 6).map((t) => t.idx));
  return getCatalog().books.filter((b) => b.r && b.b === "en" && b.c.some((c) => wanted.has(c))).slice(0, 14);
}

export const slim = ({ i, t, u, a, f, r, x, b }: RawBook): SlimBook => ({ i, t, u, a, f, r, x, b });
