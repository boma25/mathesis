"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CoverCard, Shelf } from "@/components/BookCards";
import { useBooks } from "@/lib/book-lookup";
import { useLibrary } from "@/lib/store";
import type { LibRecord, SlimBook } from "@/lib/types";

export function HomeSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/browse${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
      }}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        placeholder="Search books, authors, topics…"
        className="w-full rounded-xl border border-zinc-300 bg-transparent px-4 py-3 text-base outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 dark:border-zinc-700"
      />
    </form>
  );
}

export function LibraryStats() {
  const lib = useLibrary();
  if (!lib.ready || lib.map.size === 0) return null;
  const done = [...lib.map.values()].filter((r) => r.status === "done").length;
  return <> · {done} finished · {lib.map.size} tracked</>;
}

export function LibraryShelves() {
  const lib = useLibrary();
  const data = useMemo(() => {
    const recs = [...lib.map.values()];
    const by = (f: (r: LibRecord) => boolean, key: (r: LibRecord) => number) => recs.filter(f).sort((a, b) => key(b) - key(a));
    const resume = by((r) => r.status === "reading" && !!r.lastOpened, (r) => r.lastOpened ?? 0);
    const inResume = new Set(resume.map((r) => r.id));
    return {
      resume,
      want: by((r) => r.status === "want", (r) => r.addedAt),
      favs: by((r) => !!r.fav, (r) => r.addedAt),
      recent: by((r) => !!r.lastOpened && !inResume.has(r.id), (r) => r.lastOpened ?? 0).slice(0, 12),
    };
  }, [lib.map]);
  const books = useBooks([...data.resume, ...data.want, ...data.favs, ...data.recent].map((r) => r.id));

  const cards = (recs: LibRecord[]) => recs.map((r) => <CoverCard key={r.id} id={r.id} rec={r} book={books.get(r.id)} />);

  if (lib.ready && lib.map.size === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 p-5 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
        Nothing here yet. Open a book below, or save one to your reading list, and it will show up here so you can continue where you left off.
      </p>
    );
  }
  return (
    <>
      {data.resume.length > 0 && <Shelf title="Continue reading">{cards(data.resume)}</Shelf>}
      {data.want.length > 0 && <Shelf title="Reading list">{cards(data.want)}</Shelf>}
      {data.favs.length > 0 && <Shelf title="Favorites">{cards(data.favs)}</Shelf>}
      {data.recent.length > 0 && <Shelf title="Recently opened">{cards(data.recent)}</Shelf>}
    </>
  );
}

export function StarterShelf({ books }: { books: SlimBook[] }) {
  const lib = useLibrary();
  if (!books.length) return null;
  return (
    <Shelf title="Start reading: open directly in the app" href="/browse?fmt=readable">
      {books.map((b) => (
        <CoverCard key={b.i} id={b.i} book={b} rec={lib.map.get(b.i)} />
      ))}
    </Shelf>
  );
}
