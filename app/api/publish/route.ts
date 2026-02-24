import { NextResponse } from "next/server";
import { createArticle } from "@/lib/shopify";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const blogId = body.blogId as string | undefined;
    const title = body.title as string | undefined;
    const bodyHtml = body.bodyHtml as string | undefined;
    const authorName = (body.authorName as string) ?? "Blogbot";
    const heroImageUrl = body.heroImageUrl as string | undefined;
    const heroImageAlt = body.heroImageAlt as string | undefined;
    if (!blogId || !title || bodyHtml === undefined) {
      return NextResponse.json(
        { error: "blogId, title, and bodyHtml are required" },
        { status: 400 }
      );
    }
    const result = await createArticle({
      blogId,
      title,
      body: bodyHtml,
      author: { name: authorName },
      image:
        heroImageUrl != null && heroImageUrl !== ""
          ? { url: heroImageUrl, altText: heroImageAlt ?? title }
          : undefined,
      tags: body.tags as string[] | undefined,
      summary: body.summary as string | undefined,
    });
    const { articleCreate } = result;
    if (articleCreate.userErrors.length > 0) {
      return NextResponse.json(
        { error: articleCreate.userErrors.map((e) => e.message).join("; ") },
        { status: 400 }
      );
    }
    if (!articleCreate.article) {
      return NextResponse.json({ error: "Article was not created" }, { status: 500 });
    }
    return NextResponse.json({
      success: true,
      article: articleCreate.article,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to publish";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
