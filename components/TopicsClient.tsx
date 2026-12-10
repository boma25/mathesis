"use client";
import { useRouter } from "next/navigation";

export function LangSelect({ lang, langs }: { lang: string; langs: { code: string; name: string }[] }) {
  const router = useRouter();
  return (
    <select
      className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
      value={lang}
      onChange={(e) => router.replace(e.target.value === "en" ? "/topics" : `/topics?lang=${e.target.value}`)}
      aria-label="Book language"
    >
      {langs.map((l) => (
        <option key={l.code} value={l.code}>
          {l.name}
        </option>
      ))}
    </select>
  );
}
