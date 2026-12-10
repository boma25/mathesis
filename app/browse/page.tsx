import BrowseClient from "@/components/BrowseClient";
import { BROWSE_PAGE, langName, topicLabel } from "@/lib/catalog";
import { getCatalog, parseBrowseQuery, queryBooks, slim, topicOptions } from "@/lib/catalog-server";

export const metadata = { title: "Browse | Mathesis" };

export default async function BrowsePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = parseBrowseQuery(await searchParams);
  const { total, items, topic } = queryBooks(query, 0, BROWSE_PAGE);
  const options = topicOptions(query.lang, query.type).map((t) => ({ slug: t.slug, label: `${topicLabel(t)} (${t.c})` }));
  if (topic && !options.some((o) => o.slug === topic.slug)) options.push({ slug: topic.slug, label: topicLabel(topic) });
  return (
    <BrowseClient
      query={query}
      items={items.map(slim)}
      total={total}
      topicName={topic ? topicLabel(topic) : ""}
      topicOptions={options}
      langs={getCatalog().langs.map((l) => ({ code: l, name: langName(l) }))}
    />
  );
}
