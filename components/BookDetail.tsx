import Link from "next/link";
import Cover from "@/components/Cover";
import { Badge } from "@/components/BookCards";
import { BookButtons, BookFav, BookOffline, BookProgress, BookShelfStatus } from "@/components/BookActions";
import { FORMAT_LABEL, langName, topicHref, topicLabel } from "@/lib/catalog";
import type { SlimBook, Topic } from "@/lib/types";

export default function BookDetail({ book, license, topics }: { book: SlimBook; license: string; topics: Topic[] }) {
  const host = (() => {
    try {
      return new URL(book.u).hostname.replace(/^www\./, "");
    } catch {
      return book.u;
    }
  })();

  return (
    <article className="space-y-6">
      <Link href="/browse" className="text-sm text-zinc-500 hover:underline">
        ← Browse
      </Link>
      <div className="flex gap-4">
        <Cover id={book.i} title={book.t} className="h-44 w-32" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-xl font-bold leading-tight sm:text-2xl">{book.t}</h1>
            <BookFav id={book.i} />
          </div>
          {book.a && <p className="text-zinc-600 dark:text-zinc-400">{book.a}</p>}
          <div className="flex flex-wrap gap-1.5">
            {book.r && <Badge tone="indigo">Read in app</Badge>}
            {book.f.map((f) => (
              <Badge key={f}>{FORMAT_LABEL[f] ?? f.toUpperCase()}</Badge>
            ))}
            {license && <Badge>{license}</Badge>}
            {book.x ? <Badge tone="amber">Archived link</Badge> : null}
          </div>
          <BookProgress id={book.i} />
        </div>
      </div>

      <BookButtons book={book} host={host} />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-500">Shelf</h2>
        <BookShelfStatus id={book.i} />
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-500">Topics</h2>
        <div className="flex flex-wrap gap-2">
          {topics.map((t) => (
            <Link key={t.slug} href={topicHref(t)} className="rounded-full bg-zinc-100 px-3 py-1 text-sm hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700">
              {topicLabel(t)}
            </Link>
          ))}
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-sm dark:bg-zinc-800">{langName(book.b)}</span>
        </div>
      </section>

      <BookOffline id={book.i} />
    </article>
  );
}
