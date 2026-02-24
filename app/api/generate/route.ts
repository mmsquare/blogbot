import { NextResponse } from "next/server";
import {
  fetchProductsByIds,
  fetchOneOtherProduct,
  fetchExistingArticlesSummary,
  fetchOtherProductsForLinksByMentionCount,
  type ProductForGenerate,
} from "@/lib/shopify";
import { generateProductReviewBlog } from "@/lib/openai";

const MAX_EXISTING_POSTS = 30;
const NUM_PRODUCT_LINKS = 8;

function toProductInput(p: ProductForGenerate): { title: string; description: string; imageUrl: string | null } {
  return {
    title: p.title,
    description: p.description || p.descriptionHtml || "",
    imageUrl: p.imageUrl ?? null,
  };
}

function getStoreHost(): string {
  const raw = (process.env.SHOPIFY_STORE ?? process.env.SHOPIFY_SHOP ?? "").trim().toLowerCase();
  if (!raw) { return ""; }
  return raw.includes("myshopify.com") ? raw : `${raw}.myshopify.com`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const productIds = Array.isArray(body.productIds) ? (body.productIds as string[]) : [];
    const singleId = typeof body.productId === "string" ? body.productId : null;
    const ids = productIds.length > 0 ? productIds : singleId ? [singleId] : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "productIds or productId is required" }, { status: 400 });
    }
    const excludeIds = new Set(ids);
    const [mainProducts, existingPosts, productLinksWithCount] = await Promise.all([
      fetchProductsByIds(ids),
      fetchExistingArticlesSummary(MAX_EXISTING_POSTS),
      fetchOtherProductsForLinksByMentionCount(excludeIds, NUM_PRODUCT_LINKS, getStoreHost()),
    ]);
    if (mainProducts.length === 0) {
      return NextResponse.json({ error: "No products found" }, { status: 404 });
    }
    const productLinks = productLinksWithCount.map((p) => ({
      title: p.title,
      url: p.url,
      imageUrl: p.imageUrl,
    }));
    const alreadyMentionedTitles = productLinksWithCount
      .filter((p) => p.blogCount >= 1)
      .map((p) => p.title);
    let crossReference: ProductForGenerate | null = null;
    if (mainProducts.length === 1) {
      crossReference = await fetchOneOtherProduct(mainProducts[0].id);
    }
    const result = await generateProductReviewBlog({
      mainProducts: mainProducts.map(toProductInput),
      crossReferenceProduct: crossReference != null ? toProductInput(crossReference) : null,
      existingPosts,
      productLinks,
      alreadyMentionedTitles,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate blog";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
