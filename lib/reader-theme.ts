"use client";
import { useState } from "react";

export type ReaderTheme = "light" | "sepia" | "dark";

export const THEME_STYLE: Record<ReaderTheme, { bg: string; fg: string; filter: string }> = {
  light: { bg: "#f4f4f5", fg: "#18181b", filter: "none" },
  sepia: { bg: "#efe4cc", fg: "#3b2f1d", filter: "sepia(0.45) contrast(0.95)" },
  dark: { bg: "#121212", fg: "#e4e4e7", filter: "invert(0.9) hue-rotate(180deg)" },
};

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function usePersisted<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => read(key, fallback));
  const update = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {}
  };
  return [value, update] as const;
}
