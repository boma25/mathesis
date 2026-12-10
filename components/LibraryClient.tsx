"use client";
import Link from "next/link";
import AddFile from "./AddFile";
import Cover from "./Cover";
import { ProgressBar } from "./BookCards";
import { useBooks } from "@/lib/book-lookup";
import { deleteBlob, percent, removeRecord, useLibrary } from "@/lib/store";

export default function LibraryClient() {
  const lib = useLibrary();
  const all = [...lib.map.values()];
  const local = all.filter((r) => r.local).sort((a, b) => b.addedAt - a.addedAt);
  const offline = all.filter((r) => !r.local && r.offline);
  const books = useBooks(offline.map((r) => r.id));
  const mb = (n: number) => (n / 1048576).toFixed(1) + " MB";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My files</h1>
          <p className="text-sm text-zinc-500">Books you add here stay on this device and open in the same swipe reader.</p>
        </div>
        <AddFile />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Imported</h2>
        {lib.ready && local.length === 0 && (
          <p className="rounded-xl border border-dashed border-zinc-300 p-5 text-sm text-zinc-500 dark:border-zinc-700">
            No files yet. Download a PDF or EPUB from anywhere, then add it here to read it with progress tracking.
          </p>
        )}
        <ul className="space-y-2">
          {local.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <Cover id={r.id} title={r.local!.title} className="h-16 w-11" />
              <div className="min-w-0 flex-1">
                <Link href={`/read/${r.id}`} className="line-clamp-1 font-medium hover:underline">
                  {r.local!.title}
                </Link>
                <p className="text-xs text-zinc-500">
                  {r.local!.kind.toUpperCase()} · {mb(r.local!.size)}
                </p>
                {percent(r) > 0 && (
                  <div className="mt-1.5 max-w-48">
                    <ProgressBar pct={percent(r)} />
                  </div>
                )}
              </div>
              <button
                onClick={() => confirm(`Remove “${r.local!.title}” from this device?`) && void removeRecord(r.id)}
                className="text-sm text-rose-600 hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>

      {offline.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Saved for offline</h2>
          <ul className="space-y-2">
            {offline.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <Link href={`/book/${r.id}`} className="line-clamp-1 text-sm font-medium hover:underline">
                  {books.get(r.id)?.t ?? r.id}
                </Link>
                <span className="shrink-0 text-xs text-zinc-500">{mb(r.offline!)}</span>
                <button onClick={() => void deleteBlob(r.id)} className="text-sm text-rose-600 hover:underline">
                  Free space
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
