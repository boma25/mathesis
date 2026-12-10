"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Book, Rendition, NavItem } from "epubjs";
import { FLICK_SPEED, reducedMotion, slide, TURN_MS } from "@/lib/page-turn";
import { THEME_STYLE, usePersisted, type ReaderTheme } from "@/lib/reader-theme";

type Props = {
  blob: Blob;
  title: string;
  backHref: string;
  initialCfi?: string;
  onProgress: (p: { cfi: string; pct: number }) => void;
};

export default function EpubReader({ blob, title, backHref, initialCfi, onProgress }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const bookRef = useRef<Book | null>(null);
  const progressCb = useRef(onProgress);
  const [ui, setUi] = useState(true);
  const [err, setErr] = useState("");
  const [pct, setPct] = useState(0);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [showToc, setShowToc] = useState(false);
  const [theme, setTheme] = usePersisted<ReaderTheme>("reader-theme", "light");
  const [font, setFont] = usePersisted<number>("reader-epub-font", 100);
  const slideRef = useRef<HTMLDivElement>(null);
  const turning = useRef(false);
  const t = THEME_STYLE[theme];

  useEffect(() => {
    progressCb.current = onProgress;
  }, [onProgress]);

  /** Slides the page out (continuing from any drag offset), turns it, and slides the new page in from the other side. */
  const turn = useCallback(async (dir: 1 | -1) => {
    const r = renditionRef.current;
    const el = slideRef.current;
    if (!r || !el || turning.current) return;
    const loc = r.location as unknown as { atStart?: boolean; atEnd?: boolean } | undefined;
    if ((dir === 1 && loc?.atEnd) || (dir === -1 && loc?.atStart)) return void slide(el, "", "", TURN_MS);
    turning.current = true;
    try {
      if (reducedMotion()) {
        await slide(el, "", "", 0);
        await (dir === 1 ? r.next() : r.prev());
        return;
      }
      const shift = el.clientWidth * 0.3;
      await slide(el, `translateX(${-dir * shift}px)`, "0", TURN_MS * 0.6);
      await (dir === 1 ? r.next() : r.prev());
      await slide(el, `translateX(${dir * shift}px)`, "0", 0);
      await slide(el, "", "", TURN_MS);
    } finally {
      turning.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let book: Book | undefined;
    (async () => {
      const { default: ePub } = await import("epubjs");
      const data = await blob.arrayBuffer();
      if (cancelled || !hostRef.current) return;
      book = ePub(data);
      bookRef.current = book;
      const rendition = book.renderTo(hostRef.current, {
        width: "100%",
        height: "100%",
        flow: "paginated",
        spread: "none",
        allowScriptedContent: false,
      });
      renditionRef.current = rendition;

      for (const [name, s] of Object.entries(THEME_STYLE)) {
        rendition.themes.register(name, {
          body: { background: s.bg + " !important", color: s.fg + " !important", "line-height": "1.6 !important" },
          "a, a:link": { color: "inherit !important" },
        });
      }

      // swipe (page follows the finger) + tap zones inside the book iframe.
      // screenX, not clientX: the iframe itself moves with the finger, so its client coordinates barely change.
      rendition.hooks.content.register((contents: { document: Document }) => {
        const doc = contents.document;
        let sx = 0, sy = 0, st = 0, dx = 0;
        let axis: "x" | "y" | "" = "";
        doc.addEventListener("touchstart", (e: TouchEvent) => {
          sx = e.changedTouches[0].screenX;
          sy = e.changedTouches[0].screenY;
          st = Date.now();
          dx = 0;
          axis = turning.current ? "y" : "";
        });
        doc.addEventListener(
          "touchmove",
          (e: TouchEvent) => {
            const el = slideRef.current;
            if (!el || axis === "y") return;
            const mx = e.changedTouches[0].screenX - sx;
            const my = e.changedTouches[0].screenY - sy;
            if (!axis) {
              if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) axis = "x";
              else if (Math.abs(my) > 8) axis = "y";
              if (axis !== "x") return;
            }
            e.preventDefault();
            const loc = rendition.location as unknown as { atStart?: boolean; atEnd?: boolean } | undefined;
            dx = (mx > 0 && loc?.atStart) || (mx < 0 && loc?.atEnd) ? mx / 3 : mx;
            void slide(el, `translateX(${dx}px)`, "", 0);
          },
          { passive: false },
        );
        const release = () => {
          const el = slideRef.current;
          if (axis !== "x" || !el) return;
          axis = "";
          const v = dx / Math.max(Date.now() - st, 1);
          const w = el.clientWidth;
          if (dx < -w * 0.2 || v < -FLICK_SPEED) void turn(1);
          else if (dx > w * 0.2 || v > FLICK_SPEED) void turn(-1);
          else void slide(el, "", "", TURN_MS);
        };
        doc.addEventListener("touchend", release);
        doc.addEventListener("touchcancel", release);
        doc.addEventListener("click", (e: MouseEvent) => {
          if (Date.now() - st > 600 && st) return;
          if ((e.target as HTMLElement).closest("a")) return;
          const w = doc.documentElement.clientWidth || window.innerWidth;
          const x = e.clientX % w;
          if (x < w * 0.2) void turn(-1);
          else if (x > w * 0.8) void turn(1);
          else setUi((v) => !v);
        });
        doc.addEventListener("keyup", (e: KeyboardEvent) => {
          if (e.key === "ArrowRight") void turn(1);
          if (e.key === "ArrowLeft") void turn(-1);
        });
      });

      rendition.on("relocated", (loc: { start: { cfi: string } }) => {
        const cfi = loc.start.cfi;
        let p = 0;
        try {
          p = book!.locations.length() ? book!.locations.percentageFromCfi(cfi) : 0;
        } catch {}
        setPct(p);
        progressCb.current({ cfi, pct: p });
      });

      try {
        await rendition.display(initialCfi || undefined);
      } catch {
        await rendition.display();
      }
      void book.loaded.navigation.then((n) => !cancelled && setToc(n.toc));
      void book.ready
        .then(() => book!.locations.generate(1600))
        .then(() => {
          if (cancelled) return;
          const cur = rendition.currentLocation() as unknown as { start?: { cfi: string } } | undefined;
          if (cur?.start?.cfi) {
            const p = book!.locations.percentageFromCfi(cur.start.cfi);
            setPct(p);
            progressCb.current({ cfi: cur.start.cfi, pct: p });
          }
        })
        .catch(() => {});
    })().catch(() => !cancelled && setErr("This EPUB could not be opened."));
    return () => {
      cancelled = true;
      try {
        renditionRef.current?.destroy();
        book?.destroy();
      } catch {}
      renditionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  useEffect(() => {
    renditionRef.current?.themes.select(theme);
  }, [theme, err, ui]);
  useEffect(() => {
    renditionRef.current?.themes.fontSize(`${font}%`);
  }, [font]);
  // apply theme/font once the rendition exists
  useEffect(() => {
    const id = setInterval(() => {
      const r = renditionRef.current;
      if (r) {
        r.themes.select(theme);
        r.themes.fontSize(`${font}%`);
        clearInterval(id);
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") void turn(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") void turn(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn]);

  const bar = "absolute inset-x-0 z-10 flex items-center gap-2 px-3 py-2 backdrop-blur transition-transform duration-200";
  const btn = "rounded-lg px-3 py-1.5 text-sm font-medium bg-black/10 hover:bg-black/20 active:scale-95";

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: t.bg, color: t.fg }}>
      <div className={`${bar} top-0 ${ui ? "" : "-translate-y-full"}`} style={{ background: t.bg + "ee" }}>
        <Link href={backHref} className={btn} aria-label="Back">
          ←
        </Link>
        <div className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</div>
        <button className={btn} onClick={() => setShowToc((v) => !v)} aria-label="Contents">
          ☰
        </button>
        <button className={btn} onClick={() => setFont(Math.max(70, font - 10))} aria-label="Smaller text">
          A−
        </button>
        <button className={btn} onClick={() => setFont(Math.min(200, font + 10))} aria-label="Larger text">
          A+
        </button>
        <button
          className={btn}
          onClick={() => setTheme(theme === "light" ? "sepia" : theme === "sepia" ? "dark" : "light")}
          aria-label="Change theme"
        >
          {theme === "light" ? "☀" : theme === "sepia" ? "📜" : "🌙"}
        </button>
      </div>

      {err ? <p className="absolute inset-0 m-auto h-fit p-6 text-center">{err}</p> : null}
      <div className="absolute inset-x-0 bottom-10 top-12 overflow-hidden px-2 sm:px-10">
        <div ref={slideRef} className="h-full w-full will-change-transform">
          <div ref={hostRef} className="h-full w-full" />
        </div>
      </div>

      {showToc && (
        <div className="absolute inset-y-0 left-0 z-20 w-80 max-w-[85%] overflow-auto p-4 shadow-2xl" style={{ background: t.bg, color: t.fg }}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">Contents</h2>
            <button className={btn} onClick={() => setShowToc(false)}>
              ✕
            </button>
          </div>
          <ul className="space-y-1 text-sm">
            {toc.map((i) => (
              <li key={i.id}>
                <button
                  className="w-full rounded px-2 py-1.5 text-left hover:bg-black/10"
                  onClick={() => {
                    void renditionRef.current?.display(i.href);
                    setShowToc(false);
                  }}
                >
                  {i.label.trim()}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={`${bar} bottom-0 ${ui ? "" : "translate-y-full"}`} style={{ background: t.bg + "ee" }}>
        <button className={btn} onClick={() => void turn(-1)} aria-label="Previous page">
          ‹
        </button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/15">
          <div className="h-full bg-current opacity-60" style={{ width: `${Math.round(pct * 100)}%` }} />
        </div>
        <span className="w-12 text-center text-sm tabular-nums">{Math.round(pct * 100)}%</span>
        <button className={btn} onClick={() => void turn(1)} aria-label="Next page">
          ›
        </button>
      </div>
    </div>
  );
}
