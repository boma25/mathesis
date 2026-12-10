"use client";
import Link from "next/link";
import { useRef } from "react";
import { FavButton, ProgressBar } from "@/components/BookCards";
import { STATUS_LABEL } from "@/lib/books";
import { loadBookBlob } from "@/lib/source";
import { deleteBlob, getBlob, patchRecord, percent, useLibrary } from "@/lib/store";
import type { SlimBook, Status } from "@/lib/types";

const useRec = (id: string) => useLibrary().map.get(id);

export function BookFav({ id }: { id: string }) {
  return <FavButton id={id} rec={useRec(id)} />;
}

export function BookProgress({ id }: { id: string }) {
  const pct = percent(useRec(id));
  if (pct <= 0) return null;
  return (
    <div className="max-w-xs space-y-1">
      <ProgressBar pct={pct} />
      <p className="text-xs text-zinc-500">{pct}% read</p>
    </div>
  );
}

export function BookButtons({ book, host }: { book: SlimBook; host: string }) {
  const rec = useRec(book.i);
  const pct = percent(rec);
  const prefetched = useRef(false);
  const intent = useRef<number | undefined>(undefined);

  // When the user is about to read: EPUBs (which open only once complete) are downloaded to the device;
  // PDFs stream, so a 1-byte request is enough to have the server find a working source ahead of time.
  const prefetch = () => {
    if (prefetched.current || !book.r) return;
    intent.current = window.setTimeout(async () => {
      prefetched.current = true;
      if (await getBlob(book.i).catch(() => undefined)) return;
      if (book.r === "epub") return void loadBookBlob(book.i, book.u, () => {}).catch(() => {});
      const res = await fetch(`/api/proxy?url=${encodeURIComponent(book.u)}&mode=stream`, {
        priority: "low",
        headers: { range: "bytes=0-0" },
      }).catch(() => undefined);
      await res?.body?.cancel().catch(() => {});
    }, 150);
  };
  const cancel = () => clearTimeout(intent.current);

  const markOpened = () =>
    patchRecord(book.i, {
      lastOpened: Date.now(),
      status: rec?.status === "done" ? "done" : "reading",
      progress: rec?.progress ?? { kind: "web", pct: 0 },
    });

  return (
    <div className="flex flex-wrap gap-2">
      {book.r && (
        <Link
          href={`/read/${book.i}`}
          onPointerEnter={prefetch}
          onPointerLeave={cancel}
          onFocus={prefetch}
          onTouchStart={prefetch}
          className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          {pct > 0 ? "Continue reading" : "Read in app"}
        </Link>
      )}
      <a
        href={book.u}
        target="_blank"
        rel="noopener noreferrer"
        onClick={markOpened}
        className={`rounded-xl px-5 py-3 text-sm font-semibold ${book.r ? "border border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900" : "bg-indigo-600 text-white hover:bg-indigo-500"}`}
      >
        Open on {host} ↗
      </a>
    </div>
  );
}

export function BookShelfStatus({ id }: { id: string }) {
  const rec = useRec(id);
  const setStatus = (s: Status) => patchRecord(id, { status: rec?.status === s ? undefined : s });
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
        <button
          key={s}
          onClick={() => setStatus(s)}
          aria-pressed={rec?.status === s}
          className={`rounded-full border px-3 py-1.5 text-sm ${rec?.status === s ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300" : "border-zinc-300 dark:border-zinc-700"}`}
        >
          {STATUS_LABEL[s]}
        </button>
      ))}
    </div>
  );
}

export function BookOffline({ id }: { id: string }) {
  const rec = useRec(id);
  if (!rec?.offline) return null;
  return (
    <p className="text-sm text-zinc-500">
      Saved on this device ({(rec.offline / 1048576).toFixed(1)} MB) so it opens offline.{" "}
      <button onClick={() => void deleteBlob(id)} className="text-rose-600 underline">
        Remove
      </button>
    </p>
  );
}
