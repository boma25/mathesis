import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BookDetail from "@/components/BookDetail";
import { getCatalog, slim } from "@/lib/catalog-server";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getCatalog().books.map((b) => ({ id: b.i }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = getCatalog().byId.get(decodeURIComponent((await params).id));
  if (!book) return {};
  return { title: `${book.t} | Mathesis`, description: book.a ? `${book.t} by ${book.a}. Free to read.` : `${book.t}. Free to read.` };
}

export default async function BookPage({ params }: Props) {
  const c = getCatalog();
  const book = c.byId.get(decodeURIComponent((await params).id));
  if (!book) notFound();
  return <BookDetail book={slim(book)} license={book.s} topics={book.c.map((i) => c.topics[i])} />;
}
