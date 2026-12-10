"use client";
import type { PDFDocumentLoadingTask } from "pdfjs-dist";

type PdfJs = typeof import("pdfjs-dist");

const FIRST_BYTES = 256 * 1024;
const SMALL = 4 * 1024 * 1024;

/**
 * Opens a remote PDF before it has fully downloaded: the first bytes come from a range request, pdf.js asks for
 * any other part it needs first (e.g. the index at the end of the file), and one full download fills in the rest
 * in order. The full download is handed to `onComplete` for offline use.
 *
 * Range support is detected from `Content-Range` rather than `Content-Length`/`Accept-Ranges`, which Next.js strips
 * from streamed route responses. Returns null when the source can't serve ranges, so the caller can download normally.
 */
export async function openStreamingPdf(
  pdfjs: PdfJs,
  url: string,
  signal: AbortSignal,
  onComplete: (file: Blob) => void,
): Promise<PDFDocumentLoadingTask | null> {
  const head = await fetch(url, { headers: { range: `bytes=0-${FIRST_BYTES - 1}` }, signal });
  const total = Number(head.headers.get("content-range")?.match(/\/(\d+)$/)?.[1]);
  if (head.status !== 206 || !total) {
    await head.body?.cancel().catch(() => {});
    return null;
  }
  const first = new Uint8Array(await head.arrayBuffer());
  if (first.byteLength >= total) {
    onComplete(new Blob([first], { type: "application/pdf" }));
    return pdfjs.getDocument({ data: first.slice() });
  }

  const transport = new pdfjs.PDFDataRangeTransport(total, first);
  const firstLength = first.byteLength;
  transport.requestDataRange = (begin: number, end: number) => {
    fetch(url, { headers: { range: `bytes=${begin}-${end - 1}` }, signal })
      .then((r) => (r.status === 206 ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      // if a range fails, the full download below still delivers those bytes
      .then((buf) => transport.onDataRange(begin, new Uint8Array(buf)), () => {});
  };

  void (async () => {
    const res = await fetch(url, { signal });
    if (!res.ok || !res.body) return;
    const reader = res.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      // pdf.js already has the first bytes; it appends streamed data after them
      const skip = Math.max(0, firstLength - received);
      received += value.byteLength;
      // a copy: pdf.js transfers what it gets to its worker, which would empty the chunk kept for saving
      if (skip < value.byteLength) transport.onDataProgressiveRead(value.slice(skip));
    }
    transport.onDataProgressiveDone();
    const file = new Blob(chunks, { type: "application/pdf" });
    if (file.size === total) onComplete(file);
  })().catch(() => {});

  // small files arrive quickly in one piece, where extra range round trips would only add latency
  return pdfjs.getDocument({ range: transport, rangeChunkSize: 128 * 1024, disableAutoFetch: true, disableRange: total <= SMALL });
}
