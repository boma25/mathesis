import type { Topic } from "./types";

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

export function langName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function topicLabel(t: Pick<Topic, "n" | "p">): string {
  return t.p ? `${t.p} › ${t.n}` : t.n;
}

export const topicHref = (t: Pick<Topic, "slug" | "l">) => `/browse?topic=${t.slug}${t.l !== "en" ? `&lang=${t.l}` : ""}`;

export const FORMAT_LABEL: Record<string, string> = {
  pdf: "PDF",
  epub: "EPUB",
  html: "HTML",
  mobi: "MOBI",
  azw3: "AZW3",
  djvu: "DjVu",
};

export const BROWSE_PAGE = 40;

export type BrowseQuery = { q: string; lang: string; type: string; topic: string; fmt: string };

// Hand-picked shelves for software engineers (English topic names)
export const SE_SHELVES = [
  "Software Architecture",
  "Professional Development",
  "Programming Paradigms",
  "Object Oriented Programming",
  "Algorithms & Data Structures",
  "Security & Privacy",
  "Version Control Systems",
  "Database",
  "Cloud Computing",
  "Containers",
  "Networking",
  "Operating Systems",
  "Open Source Ecosystem",
  "Web Performance",
  "Standards",
  "Workflow",
];
