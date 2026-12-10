"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { readableKind, titleOf } from "@/lib/books";
import { keepBook, loadBookBlob, SourceError, streamUrl } from "@/lib/source";
import { getBlob, patchRecord, useLibrary } from "@/lib/store";
import type { SlimBook } from "@/lib/types";

const PdfReader = dynamic(() => import("./PdfReader"), { ssr: false });
const EpubReader = dynamic(() => import("./EpubReader"), { ssr: false });

type Phase =
  | { s: "loading"; pct: number | null }
  | { s: "ready"; src: Blob | string; page: number; cfi?: string }
  | { s: "error"; msg: string; code: SourceError["code"] | "missing" };

export default function ReaderShell({ id, book }: { id: string; book: SlimBook | null }) {
  const lib = useLibrary();
  const isLocal = id.startsWith("local-");
  const rec = lib.map.get(id);
  const ready = lib.ready;
  const kind = readableKind(rec, book);
  const title = titleOf(rec, book);
  const unreadable = ready && (!kind || (!isLocal && !book));
  const [loaded, setPhase] = useState<Phase>({ s: "loading", pct: null });
  const phase: Phase = unreadable ? { s: "error", msg: "This book can't be opened in the reader.", code: "missing" } : loaded;
  const statusRef = useRef(rec?.status);
  useEffect(() => {
    statusRef.current = rec?.status;
  }, [rec?.status]);

  // PDFs not yet on this device are streamed so page 1 shows early; if that fails, fall back to a full download
  const [noStream, setNoStream] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (unreadable) return;
    const startPage = rec?.progress?.page ?? 1;
    const startCfi = rec?.progress?.cfi;
    let alive = true;
    (async (): Promise<Blob | string> => {
      if (kind === "pdf" && !isLocal && book?.u && !noStream && !(await getBlob(id).catch(() => undefined))) return streamUrl(book.u);
      return loadBookBlob(id, book?.u, (pct) => alive && setPhase({ s: "loading", pct }));
    })().then(
      (src) => {
        if (!alive) return;
        patchRecord(id, { lastOpened: Date.now(), status: statusRef.current === "done" ? "done" : "reading" });
        setPhase({ s: "ready", src, page: startPage, cfi: startCfi });
      },
      (e) => alive && setPhase({ s: "error", msg: e instanceof Error ? e.message : "Could not load the book", code: e instanceof SourceError ? e.code : "failed" }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, id, kind, noStream]);

  const streamFailed = useCallback(() => {
    setPhase({ s: "loading", pct: null });
    setNoStream(true);
  }, []);
  const keep = useCallback((file: Blob) => void keepBook(id, file), [id]);

  const save = useCallback(
    (p: { page?: number; total?: number; cfi?: string; pct: number }) => {
      patchRecord(id, {
        progress: { kind: kind === "epub" ? "epub" : "pdf", ...p },
        lastOpened: Date.now(),
        status: p.pct >= 0.98 ? "done" : statusRef.current === "done" ? "done" : "reading",
      });
    },
    [id, kind],
  );

  const backHref = isLocal ? "/library" : `/book/${id}`;

  if (phase.s === "ready") {
    return kind === "epub" ? (
      <EpubReader blob={phase.src as Blob} title={title} backHref={backHref} initialCfi={phase.cfi} onProgress={save} />
    ) : (
      <PdfReader
        source={phase.src}
        title={title}
        backHref={backHref}
        initialPage={phase.page}
        onProgress={save}
        onStreamed={keep}
        onStreamFailed={streamFailed}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center">
      <h1 className="line-clamp-3 text-lg font-semibold">{title}</h1>
      {phase.s === "loading" ? (
        <>
          <p className="text-sm text-zinc-500">{phase.pct === null ? "Fetching the book…" : `Downloading ${Math.round(phase.pct * 100)}%`}</p>
          <div className="h-1.5 w-56 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className={`h-full rounded-full bg-indigo-500 ${phase.pct === null ? "w-1/3 animate-pulse" : ""}`}
              style={phase.pct === null ? undefined : { width: `${phase.pct * 100}%` }}
            />
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-rose-600">{phase.msg}</p>
          <div className="flex gap-2">
            {book && (
              <a
                href={book.u}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => patchRecord(id, { lastOpened: Date.now(), status: rec?.status === "done" ? "done" : "reading" })}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
              >
                Open original ↗
              </a>
            )}
            <Link href={backHref} className="rounded-xl border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
              Back
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
