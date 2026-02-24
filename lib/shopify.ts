function normalizeStore(s: string): string {
  const t = (s ?? "").trim().toLowerCase();
  if (!t) { return ""; }
  if (t.includes("myshopify.com")) { return t; }
  return t + ".myshopify.com";
}

const store = normalizeStore(process.env.SHOPIFY_STORE ?? process.env.SHOPIFY_SHOP ?? "");
const staticToken = (process.env.SHOPIFY_ACCESS_TOKEN ?? "").trim();
const clientId = (process.env.SHOPIFY_CLIENT_ID ?? "").trim();
const clientSecret = (process.env.SHOPIFY_CLIENT_SECRET ?? "").trim();
const apiVersion = "2024-10";

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

async function getAccessToken(): Promise<string> {
  if (clientId && clientSecret && store) {
    if (cachedToken && Date.now() < tokenExpiresAt - 60_000) { return cachedToken; }
    const res = await fetch(`https://${store}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token request failed ${res.status}: ${text}`);
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  const token = json.access_token;
  if (!token) { throw new Error("Token response missing access_token"); }
  cachedToken = token;
  tokenExpiresAt = Date.now() + (json.expires_in ?? 86399) * 1000;
  return token;
  }
  if (staticToken) { return staticToken; }
  throw new Error("Set SHOPIFY_ACCESS_TOKEN or (SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET) and SHOPIFY_STORE");
}

export function getShopifyGraphqlUrl(): string {
  if (!store) { return ""; }
  return `https://${store}/admin/api/${apiVersion}/graphql.json`;
}

export async function shopifyGraphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const url = getShopifyGraphqlUrl();
  if (!url) { throw new Error("SHOPIFY_STORE must be set"); }
  const token = await getAccessToken();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Shopify API error ${res.status}: ${text}`);
  }
  const json = (await res.json()) as { data?: T; errors?: Array<{ message: string }> };
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  if (json.data === undefined) {
    throw new Error("Shopify API returned no data");
  }
  return json.data as T;
}

export interface ProductOption {
  id: string;
  name: string;
  values: string[];
}

export interface ProductImage {
  id: string;
  url: string;
  altText: string | null;
}

export interface Product {
  id: string;
  title: string;
  handle: string;
  description: string;
  descriptionHtml: string;
  featuredImage: ProductImage | null;
  images: { edges: Array<{ node: ProductImage }> };
  options: ProductOption[];
  variants: { edges: Array<{ node: { id: string; title: string; price: string } }> };
}

export interface ProductsResponse {
  products: {
    edges: Array<{ node: Product; cursor: string }>;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}

const productsQuery = `
  query GetProducts($first: Int!, $query: String, $after: String) {
    products(first: $first, query: $query, after: $after) {
      edges {
        node {
          id
          title
          handle
          description
          descriptionHtml
          featuredImage { id url altText }
          images(first: 5) { edges { node { id url altText } } }
          options { id name values }
          variants(first: 5) { edges { node { id title price } } }
        }
        cursor
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export async function fetchProducts(first: number, query?: string, after?: string): Promise<ProductsResponse> {
  return shopifyGraphql<ProductsResponse>(productsQuery, { first, query: query ?? null, after: after ?? null });
}

const productByIdQuery = `
  query GetProduct($id: ID!) {
    product(id: $id) {
      id
      title
      handle
      description
      descriptionHtml
      featuredImage { id url altText }
      images(first: 1) { edges { node { id url altText } } }
      variants(first: 1) { edges { node { id title price } } }
    }
  }
`;

interface ProductByIdResponse {
  product: {
    id: string;
    title: string;
    handle: string;
    description: string;
    descriptionHtml: string;
    featuredImage: { id: string; url: string; altText: string | null } | null;
    images: { edges: Array<{ node: { id: string; url: string; altText: string | null } }> };
    variants: { edges: Array<{ node: { id: string; title: string; price: string } }> };
  } | null;
}

export interface ProductWithMeta {
  id: string;
  title: string;
  handle: string;
  description: string;
  descriptionHtml: string;
  thumbnailUrl: string | null;
  price: string | null;
  blogCount: number;
  featuredImage: ProductImage | null;
  images: { edges: Array<{ node: ProductImage }> };
  variants: { edges: Array<{ node: { id: string; title: string; price: string } }> };
}

interface ArticlesResponse {
  articles: {
    edges: Array<{ node: { id: string; body: string; title: string } }>;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}

const articlesQuery = `
  query GetArticles($first: Int!, $after: String) {
    articles(first: $first, after: $after) {
      edges {
        node {
          id
          body
          title
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

async function fetchAllArticles(): Promise<Array<{ body: string }>> {
  const out: Array<{ body: string }> = [];
  let after: string | null = null;
  const first = 50;
  for (;;) {
    const data: ArticlesResponse = await shopifyGraphql<ArticlesResponse>(articlesQuery, {
      first,
      after,
    });
    for (const edge of data.articles.edges) {
      out.push({ body: edge.node.body ?? "" });
    }
    if (!data.articles.pageInfo.hasNextPage) { break; }
    after = data.articles.pageInfo.endCursor;
    if (!after) { break; }
  }
  return out;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export interface ExistingPostSummary {
  title: string;
  snippet: string;
}

export async function fetchExistingArticlesSummary(maxArticles: number): Promise<ExistingPostSummary[]> {
  const out: ExistingPostSummary[] = [];
  let after: string | null = null;
  const first = Math.min(50, maxArticles);
  let fetched = 0;
  for (;;) {
    const data: ArticlesResponse = await shopifyGraphql<ArticlesResponse>(articlesQuery, {
      first,
      after,
    });
    for (const edge of data.articles.edges) {
      if (fetched >= maxArticles) { return out; }
      const title = edge.node.title ?? "";
      const body = edge.node.body ?? "";
      out.push({
        title,
        snippet: stripHtml(body).slice(0, 220),
      });
      fetched += 1;
    }
    if (!data.articles.pageInfo.hasNextPage || fetched >= maxArticles) { break; }
    after = data.articles.pageInfo.endCursor;
    if (!after) { break; }
  }
  return out;
}

export interface ProductLink {
  title: string;
  url: string;
  imageUrl: string | null;
}

export async function fetchOtherProductsForLinks(
  excludeIds: Set<string>,
  limit: number,
  storeHost: string
): Promise<ProductLink[]> {
  const data = await fetchProducts(Math.min(limit + excludeIds.size, 100));
  const baseUrl = storeHost.startsWith("http") ? storeHost : `https://${storeHost}`;
  const links: ProductLink[] = [];
  for (const edge of data.products.edges) {
    if (links.length >= limit) { break; }
    if (excludeIds.has(edge.node.id)) { continue; }
    const n = edge.node;
    links.push({
      title: n.title,
      url: `${baseUrl.replace(/\/$/, "")}/products/${n.handle}`,
      imageUrl: n.featuredImage?.url ?? n.images?.edges?.[0]?.node?.url ?? null,
    });
  }
  return links;
}

export interface ProductLinkWithCount extends ProductLink {
  blogCount: number;
}

export async function fetchOtherProductsForLinksByMentionCount(
  excludeIds: Set<string>,
  limit: number,
  storeHost: string
): Promise<ProductLinkWithCount[]> {
  const withCounts = await fetchProductsWithBlogCounts(250);
  const baseUrl = storeHost.startsWith("http") ? storeHost : `https://${storeHost}`;
  const links: ProductLinkWithCount[] = [];
  for (const p of withCounts) {
    if (links.length >= limit) { break; }
    if (excludeIds.has(p.id)) { continue; }
    links.push({
      title: p.title,
      url: `${baseUrl.replace(/\/$/, "")}/products/${p.handle}`,
      imageUrl: p.thumbnailUrl ?? p.images?.edges?.[0]?.node?.url ?? null,
      blogCount: p.blogCount,
    });
  }
  return links;
}

export async function fetchProductsWithBlogCounts(first: number): Promise<ProductWithMeta[]> {
  const data = await fetchProducts(first);
  const products = data.products.edges.map((e) => e.node);
  const articles = await fetchAllArticles();
  const bodyTexts = articles.map((a) => a.body.toLowerCase());
  const getBlogCount = (title: string, handle: string): number => {
    const t = title.toLowerCase();
    const h = handle.toLowerCase();
    return bodyTexts.filter(
      (body) => body.includes(t) || body.includes(h)
    ).length;
  };
  const withCount: ProductWithMeta[] = products.map((p) => ({
    ...p,
    thumbnailUrl: p.featuredImage?.url ?? null,
    price: p.variants?.edges?.[0]?.node?.price ?? null,
    blogCount: getBlogCount(p.title, p.handle),
  }));
  withCount.sort((a, b) => a.blogCount - b.blogCount);
  return withCount;
}

export interface ProductForGenerate {
  id: string;
  title: string;
  handle: string;
  description: string;
  descriptionHtml: string;
  imageUrl: string | null;
}

export async function fetchProductsByIds(ids: string[]): Promise<ProductForGenerate[]> {
  if (ids.length === 0) { return []; }
  const results = await Promise.all(
    ids.map(async (id) => {
      const data = await shopifyGraphql<ProductByIdResponse>(productByIdQuery, { id });
      const n = data.product;
      if (!n) { return null; }
      return {
        id: n.id,
        title: n.title,
        handle: n.handle,
        description: n.description ?? "",
        descriptionHtml: n.descriptionHtml ?? "",
        imageUrl: n.featuredImage?.url ?? n.images?.edges?.[0]?.node?.url ?? null,
      };
    })
  );
  const filtered: ProductForGenerate[] = [];
  for (const p of results) {
    if (p != null) { filtered.push(p); }
  }
  return filtered;
}

export async function fetchOneOtherProduct(excludeId: string): Promise<ProductForGenerate | null> {
  const data = await fetchProducts(20);
  const others = data.products.edges.filter((e) => e.node.id !== excludeId);
  if (others.length === 0) { return null; }
  const n = others[0].node;
  return {
    id: n.id,
    title: n.title,
    handle: n.handle,
    description: n.description ?? "",
    descriptionHtml: n.descriptionHtml ?? "",
    imageUrl: n.featuredImage?.url ?? n.images?.edges?.[0]?.node?.url ?? null,
  };
}

export interface Blog {
  id: string;
  title: string;
  handle: string;
}

export interface BlogsResponse {
  blogs: {
    edges: Array<{ node: Blog; cursor: string }>;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}

const blogsQuery = `
  query GetBlogs($first: Int!, $after: String) {
    blogs(first: $first, after: $after) {
      edges {
        node {
          id
          title
          handle
        }
        cursor
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export async function fetchBlogs(first: number, after?: string): Promise<BlogsResponse> {
  return shopifyGraphql<BlogsResponse>(blogsQuery, { first, after: after ?? null });
}

export interface ArticleCreateInput {
  blogId: string;
  title: string;
  body: string;
  author: { name: string };
  image?: { url: string; altText?: string };
  tags?: string[];
  summary?: string;
}

export interface ArticleCreateResponse {
  articleCreate: {
    article: { id: string; title: string; handle: string } | null;
    userErrors: Array<{ field: string[]; message: string }>;
  };
}

const articleCreateMutation = `
  mutation ArticleCreate($article: ArticleCreateInput!) {
    articleCreate(article: $article) {
      article { id title handle }
      userErrors { field message }
    }
  }
`;

function toArticleCreateVariables(input: ArticleCreateInput): Record<string, unknown> {
  const article: Record<string, unknown> = {
    blogId: input.blogId,
    title: input.title,
    body: input.body,
    author: input.author,
  };
  if (input.image?.url) {
    article.image = { url: input.image.url, altText: input.image.altText ?? input.title };
  }
  if (input.tags?.length) { article.tags = input.tags; }
  if (input.summary) { article.summary = input.summary; }
  return { article };
}

export async function createArticle(article: ArticleCreateInput): Promise<ArticleCreateResponse> {
  return shopifyGraphql<ArticleCreateResponse>(articleCreateMutation, toArticleCreateVariables(article));
}
