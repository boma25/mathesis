// Parses the EbookFoundation/free-programming-books markdown into data/catalog.json (read by the server)
// Usage: node scripts/build-catalog.mjs [path-to-repo]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO = "https://github.com/EbookFoundation/free-programming-books.git";
const src = resolve(process.argv[2] ?? process.env.BOOKS_SRC ?? "vendor/free-programming-books");
if (!existsSync(join(src, "books"))) {
  console.log("Cloning", REPO);
  execFileSync("git", ["clone", "--depth", "1", REPO, src], { stdio: "inherit" });
}

const FORMATS = new Set(
  ["pdf", "epub", "html", "mobi", "azw3", "djvu", "txt", "ps", "markdown", "md", "latex", "docx", "chm", "zip", "cbz", "ipynb", "online", "kindle", "fb2", "rtf", "odt", "source", "sources"],
);
// Dead links found by checking every URL; dropped from the catalog. Remove an entry to re-include it.
const BROKEN = new Set(JSON.parse(readFileSync(new URL("./broken-links.json", import.meta.url), "utf8")));
// Removed at the rights holder's request (also refused by the proxy)
const BLOCKED = new Set(JSON.parse(readFileSync(new URL("../data/blocked-urls.json", import.meta.url), "utf8")));
const LICENSE_RE = /(cc[ -]|creative commons|gfdl|gpl|mit\b|bsd|apache|public domain|\bpd\b|open ?content|oPL|ofl|mpl|lgpl|wtfpl|unlicense|isc\b)/i;

const files = readdirSync(join(src, "books")).filter((f) => f.endsWith(".md"));
const topics = []; // {id,name,parent,group,lang}
const topicIndex = new Map();
const books = new Map(); // url -> book
const langs = new Set();

function topicFor(lang, group, parent, name) {
  const key = [lang, group, parent, name].join("|");
  let i = topicIndex.get(key);
  if (i === undefined) {
    i = topics.length;
    topics.push({ n: name, p: parent || "", g: group, l: lang, c: 0 });
    topicIndex.set(key, i);
  }
  return i;
}

function parseRest(rest) {
  let authors = "";
  let formats = [];
  let license = "";
  const archived = /:card_file_box:/.test(rest);
  let text = rest.replace(/\*\(\s*:card_file_box:[^)]*\)\*/g, "").replace(/\*\([^)]*\)\*/g, "");
  const dash = text.indexOf(" - ");
  if (dash !== -1) text = text.slice(dash + 3);
  else text = text.replace(/^\s*-\s*/, "");
  const parens = [...text.matchAll(/\(([^()]*)\)/g)];
  const firstParen = text.indexOf("(");
  for (const m of parens) {
    const parts = m[1].split(/[,;]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (parts.length && parts.every((p) => FORMATS.has(p))) formats.push(...parts);
    else if (LICENSE_RE.test(m[1]) && !/https?:\/\//i.test(m[1])) license = m[1].trim();
  }
  authors = (firstParen === -1 ? text : text.slice(0, firstParen)).trim();
  // authors list is only trusted when the part before parentheses doesn't look like leftover junk
  authors = authors.replace(/`/g, "").replace(/\s+/g, " ").replace(/[-–,]\s*$/, "").trim();
  return { authors, formats: [...new Set(formats)], license, archived };
}

function readableKind(url) {
  const clean = url.split(/[?#]/)[0].toLowerCase();
  if (clean.endsWith(".pdf")) return "pdf";
  if (clean.endsWith(".epub")) return "epub";
  return "";
}

for (const file of files) {
  const m = file.match(/^free-programming-books-(.+)\.md$/);
  if (!m) continue;
  const code = m[1];
  const isSubjects = code === "subjects";
  const isLangs = code === "langs";
  const lang = isSubjects || isLangs ? "en" : code.replace("_", "-");
  const defaultGroup = isSubjects ? "subject" : isLangs ? "language" : "mixed";
  if (code === "en") continue; // index of the two files above
  langs.add(lang);
  let h3 = "";
  let h4 = "";
  let inIndex = true;
  let skip = false;
  for (const raw of readFileSync(join(src, "books", file), "utf8").split(/\r?\n/)) {
    const h = raw.match(/^(#{3,5})\s+(.*?)\s*$/);
    if (h) {
      const level = h[1].length;
      const title = h[2].replace(/<[^>]*>/g, "").replace(/\s*#+$/, "").trim();
      if (level === 3) {
        inIndex = /^index$/i.test(title);
        skip = /meta-?list|méta|^0\s*-/i.test(title);
        h3 = title;
        h4 = "";
      } else {
        h4 = title;
      }
      continue;
    }
    if (inIndex || skip || !h3) continue;
    const e = raw.match(/^(\s*)\*\s+\[(.+?)\]\(((?:[^()\s]|\([^()\s]*\))+)\)(.*)$/);
    if (!e) continue;
    const url = e[3].replace(/&amp;/g, "&");
    if (!/^https?:\/\//i.test(url) || BROKEN.has(url) || BLOCKED.has(url)) continue;
    const parent = h4 ? h3 : "";
    const name = h4 || h3;
    const ti = topicFor(lang, defaultGroup, parent, name);
    const existing = books.get(url);
    if (existing) {
      if (!existing.c.includes(ti)) existing.c.push(ti);
      continue;
    }
    const { authors, formats, license, archived } = parseRest(e[4]);
    books.set(url, {
      i: createHash("sha1").update(url).digest("base64url").slice(0, 8),
      t: e[2].replace(/\s+/g, " ").trim(),
      u: url,
      a: authors,
      f: formats,
      s: license,
      b: lang,
      c: [ti],
      r: readableKind(url),
      x: archived ? 1 : 0,
    });
  }
}

const list = [...books.values()];
for (const b of list) for (const ci of b.c) topics[ci].c++;
// drop empty topics, remap
const keep = topics.map((t, i) => (t.c > 0 ? i : -1));
const remap = new Map();
const outTopics = [];
keep.forEach((old) => {
  if (old >= 0) {
    remap.set(old, outTopics.length);
    outTopics.push(topics[old]);
  }
});
for (const b of list) b.c = b.c.map((c) => remap.get(c));
list.sort((a, b) => a.t.localeCompare(b.t));

const out = { generatedAt: new Date().toISOString(), langs: [...langs].sort(), topics: outTopics, books: list };
mkdirSync("data", { recursive: true });
writeFileSync("data/catalog.json", JSON.stringify(out));
const readable = list.filter((b) => b.r).length;
console.log(`books=${list.length} topics=${outTopics.length} langs=${langs.size} readable(pdf/epub)=${readable}`);
