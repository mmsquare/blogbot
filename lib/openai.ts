const apiKey = process.env.OPENAI_API_KEY ?? "";

export interface ProductInput {
  title: string;
  description: string;
  imageUrl: string | null;
}

export interface ExistingPostInput {
  title: string;
  snippet: string;
}

export interface ProductLinkInput {
  title: string;
  url: string;
  imageUrl: string | null;
}

export interface GenerateBlogParams {
  mainProducts: ProductInput[];
  crossReferenceProduct: ProductInput | null;
  existingPosts: ExistingPostInput[];
  productLinks: ProductLinkInput[];
  alreadyMentionedTitles?: string[];
}

export interface GenerateBlogResult {
  title: string;
  bodyHtml: string;
}

function buildProductImagePlaceholders(count: number): string {
  return Array.from({ length: count }, (_, i) => `[IMAGE_${i + 1}]`).join(", ");
}

const OPENING_STYLES = [
  "Open with a specific observation about the product or who it's for (no generic welcome).",
  "Open with a short, direct line about why you're talking about this piece today.",
  "Open with a question the customer might have, or a situation they're in.",
  "Open with one concrete detail (material, moment, or feeling) — no 'Welcome' or 'Hello friends'.",
  "Open with a single sentence that could stand alone as a hook.",
];

const CLOSING_STYLES = [
  "End with a single understated line or a short personal note. No 'Happy shopping!' or 'Explore our collection'.",
  "End with a question or an invitation that feels specific to this piece, not a generic CTA.",
  "End with a brief, warm sign-off that doesn't mention 'shop' or 'collection'.",
  "End with a concrete next step or a detail (e.g. how to style it), not a stock CTA.",
  "End on a feeling or a detail about the product; avoid 'thank you for supporting' or 'check them out online'.",
];

const TITLE_STYLES = [
  "Use a question or a how-to style (e.g. 'How to wear...', 'Why...').",
  "Use a concrete detail or a specific benefit, not 'Embrace/Discover/Elevate' + product name.",
  "Use a short, punchy line (3–6 words) that isn't a formula.",
  "Use a scenario or a 'when' (e.g. 'For days when...', 'When you need...').",
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function generateProductReviewBlog(params: GenerateBlogParams): Promise<GenerateBlogResult> {
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  const { mainProducts, crossReferenceProduct, existingPosts, productLinks, alreadyMentionedTitles = [] } = params;
  const imagePlaceholders = buildProductImagePlaceholders(mainProducts.length);
  const mainList = mainProducts
    .map(
      (p, i) =>
        `Product ${i + 1}: ${p.title}. Details: ${(p.description || "").slice(0, 800)}. ` +
        `Use placeholder ${"[IMAGE_" + (i + 1) + "]"} where this product's image should appear.`
    )
    .join("\n");
  const crossRef =
    crossReferenceProduct != null
      ? `Also highlight this other product from our collection: "${crossReferenceProduct.title}". ${crossReferenceProduct.description ? `Details: ${crossReferenceProduct.description.slice(0, 300)}.` : ""}`
      : "Mention or highlight at least one other product from our collection in a natural, friendly way if relevant.";

  const existingBlock =
    existingPosts.length > 0
      ? `Existing blog posts on this store (do NOT repeat their topics, angles, or content; make your post clearly distinct and fresh):
${existingPosts.map((p) => `- "${p.title}": ${p.snippet}...`).join("\n")}`
      : "";

  const refLinksForImages = productLinks.filter((p) => p.imageUrl).slice(0, 2);
  const refImagePlaceholders = refLinksForImages.map((_, i) => `[REF_IMAGE_${i + 1}]`).join(", ");
  const alreadyMentionedBlock =
    alreadyMentionedTitles.length > 0
      ? `These products have already appeared in other posts: ${alreadyMentionedTitles.join(", ")}. In this post, feature at most ONE of them as a reference (with image). Prefer the others so mention frequency stays balanced across our catalog. If all reference options have already been mentioned, you may use two, but otherwise keep repeats to at most one.`
      : "The reference products below have been mentioned least often so far; use them to keep mention frequency balanced.";
  const linksBlock =
    productLinks.length > 0
      ? `Reference at most 2 other products with both a link and their image. Use ONLY the literal placeholder text: ${refImagePlaceholders}. Output each placeholder as plain text (e.g. between two </p> and <p> tags, or on its own line). Do NOT wrap in <img> or put inside src="...". Place reference images naturally in between paragraphs — e.g. put [REF_IMAGE_1] after one paragraph in the first half of the post, and [REF_IMAGE_2] after a paragraph in the second half. Never put both reference images at the bottom or back-to-back.
${alreadyMentionedBlock}
Use these exact URLs when linking in text:
${refLinksForImages.length > 0 ? refLinksForImages.map((p) => `- ${p.title}: ${p.url}`).join("\n") : ""}
Do not reference more than 2 other products with images. You may mention other products in text with links if needed, but only 2 should get the image placeholder.`
      : "You may mention or link to other products in the store where natural (at most 2 with images).";

  const openingInstruction = pick(OPENING_STYLES);
  const closingInstruction = pick(CLOSING_STYLES);
  const titleInstruction = pick(TITLE_STYLES);

  const prompt = `You're writing a blog post as a friendly shop owner sharing your own products with customers. The voice is warm and personable, but you are the shop owner — you're not a customer who "found" something; you're sharing what you sell because you believe in it and want to help people find the right fit. The goal is to sell while being helpful and genuine. Write like a real person; avoid stock phrases and formulaic openings/closings.

Main product(s) to focus on:
${mainList}

${crossRef}

${existingBlock}

${linksBlock}

Variation (follow this time):
- Opening: ${openingInstruction}
- Closing: ${closingInstruction}
- Title: ${titleInstruction} Must be different from any existing post title listed above.

Avoid these overused patterns (rephrase or skip entirely):
- Do NOT start with: "Welcome back to our...", "Hello, lovely friends!", "Welcome to our little haven/shop/corner of style".
- Do NOT end with: "Happy shopping!", "Explore our collection today", "Stop by the shop or check them out online", "Thank you for supporting our shop", "We can't wait to see how you wear them".
- Do NOT use these phrases verbatim: "part of your jewelry collection", "touch of elegance", "not just an accessory", "withstand the test of time", "just the right touch", "luminous freshwater pearls" (unless the product is that), "elevate your everyday", "timeless elegance" (use once at most or rephrase), "excited to introduce/share".
- Vary sentence length. Mix short and long sentences. Avoid starting consecutive sentences the same way.
- Do not repeat the full product name in every paragraph; use "these", "they", "the hoops", etc. where natural.

Content focus (important):
- Do not blankly list product features or go through the product generically. Focus on the main subject.
- Talk about the quality of the product — materials, craftsmanship, how it holds up, why it's worth it.
- Describe at least 2 specific scenarios where it can be worn (or used). Use a shop-owner perspective: e.g. "We love when customers wear this for...", "It's perfect for...", "A lot of you reach for it when...". Make the scenarios concrete and relatable.

Requirements:
- Title: one catchy, SEO-friendly headline (no quotes). JSON key: "title".
- Body: 400–600 words in HTML. Use <p>, <h2>, <h3>, <ul>, <li>, <strong>, <a href="..."> as needed. No <html> or <body>.
- Tone: friendly shop owner — warm, personable, helpful. Sound like a real person, not a template.
- Hero image: the main product image will be shown as the article hero at the top (outside the body). Do NOT add a big hero-style image at the start of the body. Place main product image(s) using ${imagePlaceholders} once each in natural spots within the post (e.g. after a relevant paragraph or section), not as a duplicate hero at the top.
- Reference images: place ${refImagePlaceholders} in between paragraphs, spread through the post (one in the first half, one in the second half). Never group them at the bottom. Write the placeholder as plain text only — never inside an <img> or src attribute.
- Include a brief intro (using the opening style above), quality and wear/use scenarios, who it's for, and a short wrap-up (using the closing style above).

Reply with valid JSON only, no markdown or extra text:
{"title": "Your title here", "bodyHtml": "<p>...</p>"}`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.85,
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenAI API error ${res.status}: ${err}`);
  }
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("OpenAI returned empty content");
  }
  const parsed = JSON.parse(content) as { title?: string; bodyHtml?: string };
  const title = typeof parsed.title === "string" ? parsed.title : "Product picks";
  let bodyHtml = typeof parsed.bodyHtml === "string" ? parsed.bodyHtml : "<p>No content generated.</p>";
  for (let i = 0; i < mainProducts.length; i++) {
    const placeholder = `[IMAGE_${i + 1}]`;
    const img = mainProducts[i].imageUrl
      ? `<img src="${mainProducts[i].imageUrl}" alt="${escapeHtml(mainProducts[i].title)}" loading="lazy" style="max-width:100%;height:auto;border-radius:8px;" />`
      : "";
    bodyHtml = bodyHtml.split(placeholder).join(img);
  }
  const refProducts = productLinks.filter((p) => p.imageUrl).slice(0, 2);
  const refImageStyle = "max-width:50%;height:auto;border-radius:8px;display:block;";
  for (let i = 0; i < refProducts.length; i++) {
    const placeholder = `[REF_IMAGE_${i + 1}]`;
    const p = refProducts[i];
    const img = p.imageUrl
      ? `<a href="${escapeHtml(p.url)}"><img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.title)}" loading="lazy" style="${refImageStyle}" /></a>`
      : "";
    bodyHtml = bodyHtml.split(placeholder).join(img);
  }
  bodyHtml = removeBrokenRefImageTags(bodyHtml);
  return { title, bodyHtml };
}

function removeBrokenRefImageTags(html: string): string {
  let out = html.replace(/<img[^>]*src="[^"]*\[REF_IMAGE_\d+\][^"]*"[^>]*\s*\/?>/gi, "");
  out = out.replace(/<img[^>]*src="[^"]*&lt;a[^"]*"[^>]*\s*\/?>/gi, "");
  out = out.replace(/<img[^>]*src="[^"]*<a\s+href[^"]*"[^>]*\s*\/?>/gi, "");
  return out;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
