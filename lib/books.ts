import type { LibRecord, SlimBook } from "./types";

export function titleOf(rec?: LibRecord, book?: SlimBook | null) {
  return book?.t ?? rec?.local?.title ?? "Untitled";
}

export function readableKind(rec?: LibRecord, book?: SlimBook | null): "" | "pdf" | "epub" {
  return book?.r ?? rec?.local?.kind ?? "";
}

/** Where tapping a card should take you. */
export function openHref(id: string, rec?: LibRecord, book?: SlimBook | null) {
  return readableKind(rec, book) ? `/read/${id}` : `/book/${id}`;
}

export function hue(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

export const STATUS_LABEL = { want: "Want to read", reading: "Reading", done: "Finished" } as const;
