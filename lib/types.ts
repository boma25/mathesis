export type RawBook = {
  i: string; // id
  t: string; // title
  u: string; // url
  a: string; // authors
  f: string[]; // formats advertised
  s: string; // license
  b: string; // book language
  c: number[]; // topic indexes
  r: "" | "pdf" | "epub"; // readable in-app
  x: 0 | 1; // archived link
};

/** What the browser receives about a catalog book (no topic indexes or license). */
export type SlimBook = Pick<RawBook, "i" | "t" | "u" | "a" | "f" | "r" | "x" | "b">;

export type RawTopic = {
  n: string; // name
  p: string; // parent
  g: "subject" | "language" | "mixed";
  l: string; // book language
  c: number; // count
};

export type Topic = RawTopic & { idx: number; slug: string };

export type RawCatalog = {
  generatedAt: string;
  langs: string[];
  topics: RawTopic[];
  books: RawBook[];
};

export type Status = "want" | "reading" | "done";

export type Progress = {
  kind: "pdf" | "epub" | "web";
  page?: number;
  total?: number;
  cfi?: string;
  pct: number; // 0..1
};

export type LibRecord = {
  id: string;
  status?: Status;
  fav?: boolean;
  progress?: Progress;
  lastOpened?: number;
  addedAt: number;
  local?: { title: string; kind: "pdf" | "epub"; size: number };
  offline?: number; // bytes cached on device
};
