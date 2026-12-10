"use client";
import Link from "next/link";
import Cover from "./Cover";
import { openHref, readableKind, titleOf } from "@/lib/books";
import { FORMAT_LABEL } from "@/lib/catalog";
import { patchRecord, percent } from "@/lib/store";
import type { LibRecord, SlimBook } from "@/lib/types";

export function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Portrait card used in horizontal shelves. */
export function CoverCard({ id, book, rec }: { id: string; book?: SlimBook | null; rec?: LibRecord }) {
  // saved catalog books get their title from /api/books a moment after first paint
  const title = book || rec?.local ? titleOf(rec, book) : "";
  const pct = percent(rec);
  return (
    <Link href={openHref(id, rec, book)} className="group w-28 shrink-0 snap-start sm:w-32">
      <Cover id={id} title={title} className="h-40 w-28 transition group-hover:-translate-y-0.5 group-hover:shadow-lg sm:h-44 sm:w-32" />
      <p className="mt-2 line-clamp-2 text-xs font-medium leading-snug">{title}</p>
      {rec?.status === "reading" || pct > 0 ? (
        <div className="mt-1.5 space-y-1">
          <ProgressBar pct={pct} />
          <span className="text-[10px] text-zinc-500">{pct}%</span>
        </div>
      ) : readableKind(rec, book) ? (
        <span className="mt-1 inline-block text-[10px] font-medium text-indigo-600 dark:text-indigo-400">Read in app</span>
      ) : null}
    </Link>
  );
}

export function Shelf({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {href && (
          <Link href={href} className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
            See all
          </Link>
        )}
      </div>
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">{children}</div>
    </section>
  );
}

export function Badge({ children, tone = "zinc" }: { children: React.ReactNode; tone?: "zinc" | "indigo" | "amber" }) {
  const tones = {
    zinc: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
    indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  };
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>;
}

export function FavButton({ id, rec }: { id: string; rec?: LibRecord }) {
  return (
    <button
      onClick={() => patchRecord(id, { fav: !rec?.fav })}
      aria-label={rec?.fav ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={!!rec?.fav}
      className={`rounded-full p-2 text-lg leading-none transition hover:bg-zinc-100 dark:hover:bg-zinc-800 ${rec?.fav ? "text-rose-500" : "text-zinc-400"}`}
    >
      {rec?.fav ? "♥" : "♡"}
    </button>
  );
}

/** Row used in search results. */
export function BookRow({ book, rec }: { book: SlimBook; rec?: LibRecord }) {
  const pct = percent(rec);
  return (
    <li className="flex items-start gap-3 rounded-xl border border-zinc-200 p-3 [contain-intrinsic-size:auto_7rem] [content-visibility:auto] dark:border-zinc-800">
      <Link href={`/book/${book.i}`} className="shrink-0">
        <Cover id={book.i} title={book.t} className="h-20 w-14" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/book/${book.i}`} className="line-clamp-2 font-medium leading-snug hover:underline">
          {book.t}
        </Link>
        {book.a && <p className="mt-0.5 line-clamp-1 text-sm text-zinc-500">{book.a}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {book.r && <Badge tone="indigo">Read in app</Badge>}
          {book.f
            .filter((f) => FORMAT_LABEL[f])
            .slice(0, 4)
            .map((f) => (
              <Badge key={f}>{FORMAT_LABEL[f]}</Badge>
            ))}
          {book.x ? <Badge tone="amber">Archived link</Badge> : null}
          {rec?.status && <Badge tone="indigo">{rec.status === "done" ? "Finished" : rec.status === "reading" ? "Reading" : "Saved"}</Badge>}
        </div>
        {pct > 0 && (
          <div className="mt-2 max-w-48">
            <ProgressBar pct={pct} />
          </div>
        )}
      </div>
      <FavButton id={book.i} rec={rec} />
    </li>
  );
}
