#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

function loadEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) {
    console.error(".env not found.");
    process.exit(1);
  }
  const content = fs.readFileSync(envPath, "utf8");
  const env = {};
  for (const line of content.split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (m) { env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim(); }
  }
  return env;
}

function normalizeStore(store) {
  const s = (store || "").trim().toLowerCase();
  if (!s) { return ""; }
  if (s.includes("myshopify.com")) { return s; }
  return s + ".myshopify.com";
}

async function getToken(env) {
  const staticToken = (env.SHOPIFY_ACCESS_TOKEN || "").trim();
  const store = normalizeStore(env.SHOPIFY_STORE || env.SHOPIFY_SHOP || "");
  const clientId = (env.SHOPIFY_CLIENT_ID || "").trim();
  const clientSecret = (env.SHOPIFY_CLIENT_SECRET || "").trim();
  if (clientId && clientSecret && store) {
    const tokenRes = await fetch(`https://${store}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
    });
    const tokenJson = await tokenRes.json().catch(() => ({}));
    if (tokenRes.ok && tokenJson.access_token) { return tokenJson.access_token; }
  }
  if (staticToken) { return staticToken; }
  throw new Error("Could not get token");
}

const articlesQuery = `
  query GetArticles($first: Int!, $after: String) {
    articles(first: $first, after: $after) {
      edges { node { id title body } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const productsQuery = `
  query GetProducts($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      edges { node { id title handle } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

function stripHtml(html) {
  return (html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function getFirstSentence(text) {
  const m = (text || "").match(/^[^.!?]+[.!?]/);
  return m ? m[0].trim() : (text || "").slice(0, 80).trim();
}

function getLastSentence(text) {
  const trimmed = (text || "").trim();
  const last = trimmed.match(/[^.!?]+[.!?]\s*$/);
  return last ? last[0].trim() : trimmed.slice(-80).trim();
}

function getNgrams(text, n) {
  const words = (text || "").toLowerCase().replace(/[^\w\s]/g, " ").split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i <= words.length - n; i++) {
    out.push(words.slice(i, i + n).join(" "));
  }
  return out;
}

function countPhrases(texts, n) {
  const counts = {};
  for (const text of texts) {
    for (const phrase of getNgrams(text, n)) {
      if (phrase.length < 20) { continue; }
      counts[phrase] = (counts[phrase] || 0) + 1;
    }
  }
  return Object.entries(counts).filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]);
}

async function main() {
  const env = loadEnv();
  const store = normalizeStore(env.SHOPIFY_STORE || env.SHOPIFY_SHOP || "");
  const token = await getToken(env);
  const url = `https://${store}/admin/api/2024-10/graphql.json`;
  const articles = [];
  let after = null;
  do {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query: articlesQuery, variables: { first: 50, after } }),
    });
    const json = await res.json();
    if (json.errors?.length) {
      console.error("GraphQL errors:", json.errors);
      process.exit(1);
    }
    const edges = json.data?.articles?.edges || [];
    for (const e of edges) {
      articles.push({ title: e.node.title || "", body: e.node.body || "" });
    }
    const pageInfo = json.data?.articles?.pageInfo || {};
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after);

  const products = [];
  after = null;
  do {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query: productsQuery, variables: { first: 100, after } }),
    });
    const json = await res.json();
    if (json.errors?.length) {
      console.error("GraphQL errors:", json.errors);
      process.exit(1);
    }
    const edges = json.data?.products?.edges || [];
    for (const e of edges) {
      products.push({ id: e.node.id, title: e.node.title || "", handle: e.node.handle || "" });
    }
    const pageInfo = json.data?.products?.pageInfo || {};
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after);

  if (articles.length === 0) {
    console.log("No articles found. Add some generated blogs and run again.");
    return;
  }

  const plainTexts = articles.map((a) => stripHtml(a.body));
  const bodyTextsLower = plainTexts.map((t) => t.toLowerCase());
  const firstSentences = plainTexts.map(getFirstSentence);
  const lastSentences = plainTexts.map(getLastSentence);

  const productMentionCounts = products.map((p) => {
    const t = (p.title || "").toLowerCase();
    const h = (p.handle || "").toLowerCase();
    const count = bodyTextsLower.filter((body) => body.includes(t) || body.includes(h)).length;
    return { title: p.title, handle: p.handle, mentionCount: count };
  });
  productMentionCounts.sort((a, b) => b.mentionCount - a.mentionCount);

  const report = {
    totalArticles: articles.length,
    titles: articles.map((a) => a.title),
    productMentionCounts: productMentionCounts.slice(0, 30),
    firstSentencePatterns: countPhrases(firstSentences, 4),
    lastSentencePatterns: countPhrases(lastSentences, 4),
    repeatedPhrases3: countPhrases(plainTexts, 3).slice(0, 25),
    repeatedPhrases4: countPhrases(plainTexts, 4).slice(0, 25),
    sampleFirstSentences: firstSentences.slice(0, 8),
    sampleLastSentences: lastSentences.slice(0, 8),
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
