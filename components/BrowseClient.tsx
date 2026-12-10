"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { BookRow } from "@/components/BookCards";
import type { BrowseQuery } from "@/lib/catalog";
import { useLibrary } from "@/lib/store";
import type { SlimBook } from "@/lib/types";

const FORMATS = [
  ["all", "Any format"],
  ["readable", "Read in app"],
  ["pdf", "PDF"],
  ["epub", "EPUB"],
  ["html", "HTML"],
] as const;

const sel =
  "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900";

const DEFAULTS: Record<string, string> = { lang: "en", type: "all", fmt: "all" };

function toParams(query: BrowseQuery) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v && v !== DEFAULTS[k]) p.set(k, v);
  return p;
}

type Props = {
  query: BrowseQuery;
  items: SlimBook[];
  total: number;
  topicName: string;
  topicOptions: { slug: string; label: string }[];
  langs: { code: string; name: string }[];
};

export default function BrowseClient({ query, items, total, topicName, topicOptions, langs }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(query.q);

  const setParam = (patch: Partial<BrowseQuery>) => {
    const next = toParams({ ...query, ...patch });
    startTransition(() => router.replace(`/browse${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  // debounce typing into the URL
  useEffect(() => {
    if (text.trim() === query.q) return;
    const id = setTimeout(() => setParam({ q: text.trim() }), 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Browse</h1>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        type="search"
        placeholder="Search title or author"
        className="w-full rounded-xl border border-zinc-300 bg-transparent px-4 py-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 dark:border-zinc-700"
      />
      <div className="flex flex-wrap gap-2">
        <select className={sel} value={query.lang} onChange={(e) => setParam({ lang: e.target.value, topic: "" })} aria-label="Book language">
          {langs.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
        {query.lang === "en" && (
          <select className={sel} value={query.type} onChange={(e) => setParam({ type: e.target.value, topic: "" })} aria-label="Group">
            <option value="all">Subjects + languages</option>
            <option value="subject">By subject</option>
            <option value="language">By programming language</option>
          </select>
        )}
        <select className={`${sel} max-w-full`} value={query.topic} onChange={(e) => setParam({ topic: e.target.value })} aria-label="Topic">
          <option value="">All topics</option>
          {topicOptions.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.label}
            </option>
          ))}
        </select>
        <select className={sel} value={query.fmt} onChange={(e) => setParam({ fmt: e.target.value })} aria-label="Format">
          {FORMATS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>

      <div className={pending ? "opacity-60 transition-opacity" : "transition-opacity"}>
        <Results key={toParams(query).toString()} query={query} items={items} total={total} topicName={topicName} />
      </div>
    </div>
  );
}

function Results({ query, items, total, topicName }: Pick<Props, "query" | "items" | "total" | "topicName">) {
  const lib = useLibrary();
  const [more, setMore] = useState<SlimBook[]>([]);
  const [loading, setLoading] = useState(false);
  const shown = [...items, ...more];

  const loadMore = async () => {
    setLoading(true);
    try {
      const p = toParams(query);
      p.set("offset", String(shown.length));
      const res = await fetch(`/api/search?${p}`);
      if (res.ok) {
        const data = (await res.json()) as { items: SlimBook[] };
        setMore((m) => [...m, ...data.items]);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-500">
        {total.toLocaleString()} {total === 1 ? "book" : "books"}
        {topicName && ` in ${topicName}`}
      </p>
      <ul className="space-y-2">
        {shown.map((b) => (
          <BookRow key={b.i} book={b} rec={lib.map.get(b.i)} />
        ))}
      </ul>
      {total > shown.length && (
        <button
          onClick={() => void loadMore()}
          disabled={loading}
          className="w-full rounded-xl border border-zinc-300 py-3 text-sm font-medium hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          {loading ? "Loading…" : `Show more (${total - shown.length} left)`}
        </button>
      )}
      {total === 0 && <p className="py-10 text-center text-zinc-500">No books match. Try fewer filters or another spelling.</p>}
    </div>
  );
}
