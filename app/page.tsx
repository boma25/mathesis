import Link from "next/link";
import AddFile from "@/components/AddFile";
import { HomeSearch, LibraryShelves, LibraryStats, StarterShelf } from "@/components/HomeClient";
import { topicLabel } from "@/lib/catalog";
import { getCatalog, seShelves, slim, starterBooks } from "@/lib/catalog-server";

export default function Dashboard() {
  const count = getCatalog().books.length;
  const shelves = seShelves();
  const starter = starterBooks().map(slim);

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Your library</h1>
            <p className="text-sm text-zinc-500">
              {count.toLocaleString("en")} free books
              <LibraryStats />
            </p>
          </div>
          <AddFile openAfter />
        </div>
        <HomeSearch />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Software engineering shelves</h2>
        <div className="flex flex-wrap gap-2">
          {shelves.map((t) => (
            <Link
              key={t.slug}
              href={`/browse?topic=${t.slug}`}
              className="rounded-full border border-zinc-300 px-3 py-1.5 text-sm hover:border-indigo-500 hover:text-indigo-600 dark:border-zinc-700 dark:hover:text-indigo-400"
            >
              {topicLabel(t)} <span className="text-zinc-400">{t.c}</span>
            </Link>
          ))}
          <Link href="/topics" className="rounded-full px-3 py-1.5 text-sm text-indigo-600 hover:underline dark:text-indigo-400">
            All topics →
          </Link>
        </div>
      </section>

      <LibraryShelves />
      <StarterShelf books={starter} />
    </div>
  );
}
