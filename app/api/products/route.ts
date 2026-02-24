import { NextResponse } from "next/server";
import { fetchProductsWithBlogCounts } from "@/lib/shopify";

export async function GET() {
  try {
    const first = 250;
    const products = await fetchProductsWithBlogCounts(first);
    return NextResponse.json({ products });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch products";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
