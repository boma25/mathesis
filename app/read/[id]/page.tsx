import ReaderShell from "@/components/ReaderShell";
import { getCatalog, slim } from "@/lib/catalog-server";

export default async function ReadPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const book = getCatalog().byId.get(id);
  return <ReaderShell id={id} book={book ? slim(book) : null} />;
}
