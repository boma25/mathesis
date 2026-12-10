import { NextRequest, NextResponse } from "next/server";
import { getCatalog, slim } from "@/lib/catalog-server";
import type { SlimBook } from "@/lib/types";

export const runtime = "nodejs";

export function GET(req: NextRequest) {
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 200);
  const { byId } = getCatalog();
  const books = ids.map((id) => byId.get(id)).filter((b) => !!b).map(slim) satisfies SlimBook[];
  return NextResponse.json(books, { headers: { "Cache-Control": "public, max-age=300" } });
}
