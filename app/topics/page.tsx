import Link from "next/link";
import { LangSelect } from "@/components/TopicsClient";
import { langName, topicHref, topicLabel } from "@/lib/catalog";
import { getCatalog } from "@/lib/catalog-server";
import type { Topic } from "@/lib/types";

export const metadata = { title: "Topics | Mathesis" };

function Grid({ title, topics }: { title: string; topics: Topic[] }) {
  if (!topics.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {topics.map((t) => (
          <Link key={t.slug} href={topicHref(t)} className="rounded-xl border border-zinc-200 p-3 hover:border-indigo-500 dark:border-zinc-800">
            <div className="line-clamp-2 text-sm font-medium">{topicLabel(t)}</div>
            <div className="mt-1 text-xs text-zinc-500">{t.c} books</div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default async function TopicsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = getCatalog();
  const raw = (await searchParams).lang;
  const lang = (Array.isArray(raw) ? raw[0] : raw) || "en";
  const mine = c.topics.filter((t) => t.l === lang).sort((a, b) => topicLabel(a).localeCompare(topicLabel(b)));
  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Topics</h1>
        <LangSelect lang={lang} langs={c.langs.map((l) => ({ code: l, name: langName(l) }))} />
      </div>
      {lang === "en" ? (
        <>
          <Grid title="By subject" topics={mine.filter((t) => t.g === "subject")} />
          <Grid title="By programming language" topics={mine.filter((t) => t.g === "language")} />
        </>
      ) : (
        <Grid title={langName(lang)} topics={mine} />
      )}
    </div>
  );
}
