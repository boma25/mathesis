import { NextRequest, NextResponse } from "next/server";
import { BROWSE_PAGE } from "@/lib/catalog";
import { parseBrowseQuery, queryBooks, slim } from "@/lib/catalog-server";

export const runtime = "nodejs";

export function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const offset = Math.max(0, Number(sp.get("offset")) || 0);
  const { total, items } = queryBooks(parseBrowseQuery(sp), offset, BROWSE_PAGE);
  return NextResponse.json({ total, items: items.map(slim) }, { headers: { "Cache-Control": "public, max-age=300" } });
}
