"use client";
import { createStore, del, entries, get, set, type UseStore } from "idb-keyval";
import { useSyncExternalStore } from "react";
import type { LibRecord } from "./types";

type Snap = { ready: boolean; map: Map<string, LibRecord> };

const EMPTY: Snap = { ready: false, map: new Map() };
let snap: Snap = EMPTY;
let started = false;
const listeners = new Set<() => void>();

let recStore: UseStore | undefined;
let fileStore: UseStore | undefined;
const records = () => (recStore ??= createStore("booklib-records", "records"));
const files = () => (fileStore ??= createStore("booklib-files", "files"));

function emit(next: Snap) {
  snap = next;
  listeners.forEach((l) => l());
}

async function start() {
  if (started) return;
  started = true;
  try {
    const all = await entries<string, LibRecord>(records());
    emit({ ready: true, map: new Map(all) });
  } catch {
    emit({ ready: true, map: new Map() });
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  void start();
  return () => listeners.delete(l);
}

export function useLibrary() {
  const s = useSyncExternalStore(subscribe, () => snap, () => EMPTY);
  return { ready: s.ready, map: s.map };
}

export function patchRecord(id: string, patch: Partial<LibRecord>) {
  const prev = snap.map.get(id);
  const next: LibRecord = { ...(prev ?? { id, addedAt: Date.now() }), ...patch, id };
  const map = new Map(snap.map);
  map.set(id, next);
  emit({ ready: true, map });
  void set(id, next, records());
}

export async function removeRecord(id: string) {
  const map = new Map(snap.map);
  map.delete(id);
  emit({ ready: true, map });
  await Promise.all([del(id, records()), del(id, files())]);
}

export const getBlob = (id: string) => get<Blob>(id, files());

export async function putBlob(id: string, blob: Blob) {
  await set(id, blob, files());
}

export async function deleteBlob(id: string) {
  await del(id, files());
  patchRecord(id, { offline: undefined });
}

export async function importLocalFile(file: File): Promise<string> {
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext !== "pdf" && ext !== "epub") throw new Error("Only PDF and EPUB files can be imported");
  const id = "local-" + crypto.randomUUID().slice(0, 8);
  await putBlob(id, file);
  patchRecord(id, {
    local: { title: file.name.replace(/\.(pdf|epub)$/i, ""), kind: ext, size: file.size },
    status: "want",
  });
  return id;
}

export function percent(r?: LibRecord) {
  return Math.round((r?.progress?.pct ?? 0) * 100);
}
