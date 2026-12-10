"use client";
import { getBlob, patchRecord, putBlob } from "./store";

export class SourceError extends Error {
  constructor(
    message: string,
    public readonly code: "not-direct" | "too-large" | "failed",
  ) {
    super(message);
  }
}

/** Returns the book bytes: from this device if cached, otherwise through the proxy (then cached). */
export async function loadBookBlob(
  id: string,
  url: string | undefined,
  onProgress: (fraction: number | null) => void,
): Promise<Blob> {
  const cached = await getBlob(id);
  if (cached) return cached;
  if (!url) throw new SourceError("Missing source", "failed");

  const res = await fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
  if (!res.ok) {
    let msg = "Could not download this book";
    try {
      msg = ((await res.json()) as { error?: string }).error ?? msg;
    } catch {}
    throw new SourceError(msg, res.status === 415 ? "not-direct" : res.status === 413 ? "too-large" : "failed");
  }
  const total = Number(res.headers.get("content-length")) || 0;
  const type = res.headers.get("content-type") ?? "application/octet-stream";
  if (!res.body) {
    const blob = await res.blob();
    await keepBook(id, blob);
    return blob;
  }
  const reader = res.body.getReader();
  const chunks: BlobPart[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value as BlobPart);
    received += value.length;
    onProgress(total ? Math.min(received / total, 1) : null);
  }
  const blob = new Blob(chunks, { type });
  await keepBook(id, blob);
  return blob;
}

/** Saves a downloaded book on this device for offline reading. */
export async function keepBook(id: string, blob: Blob) {
  try {
    await putBlob(id, blob);
    patchRecord(id, { offline: blob.size });
  } catch {
    // storage full: still readable this session
  }
}

/**
 * URL the PDF reader can load progressively (byte ranges), so the first page shows before the whole file arrives:
 * the shared R2 copy when there is one, otherwise the proxy in stream mode.
 */
export async function streamUrl(url: string): Promise<string> {
  const q = `/api/proxy?url=${encodeURIComponent(url)}`;
  try {
    const res = await fetch(`${q}&mode=locate`);
    const hit = res.ok ? ((await res.json()) as { url?: string | null }).url : null;
    if (hit) return hit;
  } catch {}
  return `${q}&mode=stream`;
}
