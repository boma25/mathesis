"use client";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { FLICK_SPEED, reducedMotion, TURN_EASE, TURN_MS } from "@/lib/page-turn";
import { openStreamingPdf } from "@/lib/pdf-stream";
import { THEME_STYLE, usePersisted, type ReaderTheme } from "@/lib/reader-theme";

const PAGE_CACHE = 8;

type Props = {
  /** The file itself, or a URL pdf.js loads progressively with byte-range requests */
  source: Blob | string;
  title: string;
  backHref: string;
  initialPage: number;
  onProgress: (p: { page: number; total: number; pct: number }) => void;
  /** URL sources: the complete file once it has fully arrived */
  onStreamed?: (file: Blob) => void;
  /** URL sources: the document could not be opened from the URL */
  onStreamFailed?: () => void;
};

export default function PdfReader({ source, title, backHref, initialPage, onProgress, onStreamed, onStreamFailed }: Props) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [zoom, setZoom] = useState(1);
  const [ui, setUi] = useState(true);
  const [err, setErr] = useState("");
  const [size, setSize] = useState(0);
  const [theme, setTheme] = usePersisted<ReaderTheme>("reader-theme", "light");
  const wrapRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const canvases = useRef(new Map<number, HTMLCanvasElement>());
  const drawn = useRef(new Map<string, HTMLCanvasElement>());
  const pageRef = useRef(page);
  const pending = useRef<{ timer: number; commit: () => void } | null>(null);
  const total = doc?.numPages ?? 0;
  const zoomed = zoom > 1.05;
  const t = THEME_STYLE[theme];

  useLayoutEffect(() => {
    pageRef.current = page;
  }, [page]);

  // load document
  useEffect(() => {
    let cancelled = false;
    let loading: PDFDocumentLoadingTask | undefined;
    const abort = new AbortController();
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      if (typeof source === "string") {
        try {
          loading = (await openStreamingPdf(pdfjs, source, abort.signal, (file) => !cancelled && onStreamed?.(file))) ?? undefined;
          if (!loading) throw new Error("No range support");
          await loading.promise;
        } catch (e) {
          if (cancelled) return;
          if (onStreamFailed) return onStreamFailed();
          throw e;
        }
      } else {
        loading = pdfjs.getDocument({ data: new Uint8Array(await source.arrayBuffer()) });
      }
      const d = await loading.promise;
      if (cancelled) return;
      setDoc(d);
      setPage((p) => Math.min(Math.max(p, 1), d.numPages));
    })().catch(() => !cancelled && setErr("This PDF could not be opened."));
    return () => {
      cancelled = true;
      abort.abort();
      void loading?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  // re-render when the viewport changes
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize(el.clientWidth * 10000 + el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // render the current page, then its neighbours so a swipe can reveal them.
  // Each canvas belongs to one page number (React key), so a turn just moves already-drawn canvases.
  useEffect(() => {
    if (!doc) return;
    const tasks: RenderTask[] = [];
    let cancelled = false;
    const draw = async (n: number) => {
      const canvas = canvases.current.get(n);
      const wrap = wrapRef.current;
      if (!canvas || !wrap || cancelled) return;
      const p = await doc.getPage(n);
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const fit = Math.min((wrap.clientWidth - 16) / base.width, (wrap.clientHeight - 16) / base.height);
      const css = Math.max(fit, 0.1) * zoom;
      // above 2x the extra sharpness is hard to see but the pixel cost grows quickly
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const key = `${css.toFixed(4)}@${dpr}`;
      if (canvas.dataset.k === key) return;
      const vp = p.getViewport({ scale: css * dpr });
      // draw off-screen first so the visible canvas never flashes blank; keep recent pages for instant revisits
      let off = drawn.current.get(`${n}:${key}`);
      if (!off) {
        off = document.createElement("canvas");
        off.width = Math.floor(vp.width);
        off.height = Math.floor(vp.height);
        const task = p.render({ canvas: off, viewport: vp });
        tasks.push(task);
        await task.promise;
        if (cancelled) return;
        drawn.current.set(`${n}:${key}`, off);
        if (drawn.current.size > PAGE_CACHE) drawn.current.delete(drawn.current.keys().next().value!);
      }
      canvas.width = off.width;
      canvas.height = off.height;
      canvas.style.width = `${vp.width / dpr}px`;
      canvas.style.height = `${vp.height / dpr}px`;
      canvas.getContext("2d")?.drawImage(off, 0, 0);
      canvas.dataset.k = key;
    };
    (async () => {
      await draw(page);
      if (zoom <= 1.05) {
        await draw(page + 1);
        await draw(page - 1);
      }
    })().catch(() => {});
    return () => {
      cancelled = true;
      for (const task of tasks) task.cancel();
    };
  }, [doc, page, zoom, size]);

  // save progress (debounced)
  useEffect(() => {
    if (!total) return;
    const id = setTimeout(() => onProgress({ page, total, pct: total > 1 ? (page - 1) / (total - 1) : 1 }), 500);
    return () => clearTimeout(id);
  }, [page, total, onProgress]);

  const showPage = useCallback((n: number) => {
    flushSync(() => setPage(n));
    wrapRef.current?.scrollTo({ top: 0, left: 0 });
  }, []);

  const finishPending = () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    p.commit();
  };

  const snapBack = () => {
    const s = stripRef.current;
    if (!s || zoomed) return;
    s.style.transition = `transform ${TURN_MS}ms ${TURN_EASE}`;
    s.style.transform = "translateX(-100%)";
  };

  const turn = useCallback(
    (dir: 1 | -1) => {
      finishPending();
      const next = pageRef.current + dir;
      const s = stripRef.current;
      if (next < 1 || next > total) return snapBack();
      if (!s || zoomed || reducedMotion()) return showPage(next);
      s.style.transition = `transform ${TURN_MS}ms ${TURN_EASE}`;
      s.style.transform = `translateX(${-100 - dir * 100}%)`;
      const commit = () => {
        pending.current = null;
        showPage(next);
        s.style.transition = "none";
        s.style.transform = "translateX(-100%)";
      };
      pending.current = { commit, timer: window.setTimeout(commit, TURN_MS) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [total, zoomed, showPage],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) turn(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) turn(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn]);

  // the page follows the finger; on release it turns (far or fast enough) or springs back
  const drag = useRef<{ x: number; y: number; t: number; dx: number; axis?: "x" | "y" } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button > 0) return;
    finishPending();
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), dx: 0 };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const s = stripRef.current;
    if (!d || !s || zoomed) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.axis) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        d.axis = "x";
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
      } else if (Math.abs(dy) > 8) d.axis = "y";
    }
    if (d.axis !== "x") return;
    const atEdge = (dx > 0 && pageRef.current <= 1) || (dx < 0 && pageRef.current >= total);
    d.dx = atEdge ? dx / 3 : dx;
    s.style.transition = "none";
    s.style.transform = `translateX(calc(-100% + ${d.dx}px))`;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const w = wrapRef.current?.clientWidth ?? 1;
    if (d.axis === "x") {
      const v = d.dx / Math.max(performance.now() - d.t, 1);
      if (d.dx < -w * 0.25 || v < -FLICK_SPEED) turn(1);
      else if (d.dx > w * 0.25 || v > FLICK_SPEED) turn(-1);
      else snapBack();
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && performance.now() - d.t < 400) {
      const x = e.clientX - (wrapRef.current?.getBoundingClientRect().left ?? 0);
      if (x < w * 0.25) turn(-1);
      else if (x > w * 0.75) turn(1);
      else setUi((v) => !v);
    }
  };
  const onPointerCancel = () => {
    drag.current = null;
    snapBack();
  };

  const bar = "absolute inset-x-0 z-10 flex items-center gap-2 px-3 py-2 backdrop-blur transition-transform duration-200";
  const btn = "rounded-lg px-3 py-1.5 text-sm font-medium bg-black/10 hover:bg-black/20 active:scale-95";

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: t.bg, color: t.fg }}>
      <div className={`${bar} top-0 ${ui ? "" : "-translate-y-full"}`} style={{ background: t.bg + "ee" }}>
        <Link href={backHref} className={btn} aria-label="Back">
          ←
        </Link>
        <div className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</div>
        <button className={btn} onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))} aria-label="Zoom out">
          −
        </button>
        <button className={btn} onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))} aria-label="Zoom in">
          +
        </button>
        <button
          className={btn}
          onClick={() => setTheme(theme === "light" ? "sepia" : theme === "sepia" ? "dark" : "light")}
          aria-label="Change theme"
        >
          {theme === "light" ? "☀" : theme === "sepia" ? "📜" : "🌙"}
        </button>
      </div>

      <div
        ref={wrapRef}
        className={`absolute inset-0 flex select-none ${zoomed ? "overflow-auto" : "overflow-hidden"}`}
        style={{ touchAction: zoomed ? "auto" : "pan-y pinch-zoom" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {err ? (
          <p className="m-auto p-6 text-center">{err}</p>
        ) : !doc ? (
          <p className="m-auto animate-pulse p-6 text-sm opacity-70">Opening…</p>
        ) : (
          <div
            ref={stripRef}
            className={zoomed ? "flex min-h-full min-w-full" : "flex h-full w-full will-change-transform"}
            style={{ transform: zoomed ? "none" : "translateX(-100%)" }}
          >
            {(zoomed ? [page] : [page - 1, page, page + 1]).map((n) =>
              n < 1 || n > total ? (
                <div key={`none${n}`} className="h-full w-full shrink-0" />
              ) : (
                <div key={n} className={zoomed ? "flex min-h-full min-w-full" : "flex h-full w-full shrink-0 overflow-hidden"}>
                  <canvas
                    ref={(el) => {
                      if (el) canvases.current.set(n, el);
                      else canvases.current.delete(n);
                    }}
                    className="m-auto shadow-lg [&:not([data-k])]:invisible"
                    style={{ filter: t.filter }}
                  />
                </div>
              ),
            )}
          </div>
        )}
      </div>

      <div className={`${bar} bottom-0 ${ui ? "" : "translate-y-full"}`} style={{ background: t.bg + "ee" }}>
        <button className={btn} onClick={() => turn(-1)} disabled={page <= 1} aria-label="Previous page">
          ‹
        </button>
        <input
          type="range"
          min={1}
          max={Math.max(total, 1)}
          value={page}
          onChange={(e) => {
            finishPending();
            setPage(Number(e.target.value));
          }}
          className="flex-1"
          aria-label="Page"
        />
        <span className="w-20 text-center text-sm tabular-nums">
          {page} / {total || "…"}
        </span>
        <button className={btn} onClick={() => turn(1)} disabled={page >= total} aria-label="Next page">
          ›
        </button>
      </div>
    </div>
  );
}
