import { NextResponse } from "next/server";
import { fetchBlogs } from "@/lib/shopify";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const after = searchParams.get("after") ?? undefined;
    const first = Math.min(Number(searchParams.get("first")) || 20, 50);
    const data = await fetchBlogs(first, after);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch blogs";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
