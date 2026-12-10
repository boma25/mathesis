"use client";
import { useEffect, useState } from "react";
import type { SlimBook } from "./types";

const known = new Map<string, SlimBook | null>();

async function fetchBooks(ids: string[]) {
  const missing = ids.filter((id) => !id.startsWith("local-") && !known.has(id));
  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    const res = await fetch(`/api/books?ids=${chunk.map(encodeURIComponent).join(",")}`);
    if (!res.ok) throw new Error("books " + res.status);
    const found = (await res.json()) as SlimBook[];
    const byId = new Map(found.map((b) => [b.i, b]));
    for (const id of chunk) known.set(id, byId.get(id) ?? null);
  }
}

/** Catalog details for the given ids (e.g. the user's saved books), fetched in small batches and remembered. */
export function useBooks(ids: string[]): Map<string, SlimBook> {
  const key = [...new Set(ids)].sort().join(",");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetchBooks(key.split(",")).then(
      () => alive && setVersion((v) => v + 1),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [key]);
  const out = new Map<string, SlimBook>();
  void version;
  for (const id of key ? key.split(",") : []) {
    const b = known.get(id);
    if (b) out.set(id, b);
  }
  return out;
}
