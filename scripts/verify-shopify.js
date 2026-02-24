#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

function loadEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) {
    console.error(".env not found. Copy .env.example to .env and set SHOPIFY_STORE and either (SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET) or SHOPIFY_ACCESS_TOKEN.");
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
    const tokenUrl = `https://${store}/admin/oauth/access_token`;
    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    const tokenText = await tokenRes.text();
    const tokenJson = tokenText ? (() => { try { return JSON.parse(tokenText); } catch { return {}; } })() : {};
    if (!tokenRes.ok) {
      throw new Error("Token request failed " + tokenRes.status + ": " + (tokenJson.error || tokenJson.message || tokenText));
    }
    if (tokenJson.error) {
      throw new Error("Token error: " + (tokenJson.error_description || tokenJson.error));
    }
    const token = tokenJson.access_token || "";
    if (token) { return token; }
    throw new Error("Token response missing access_token: " + tokenText.slice(0, 200));
  }
  if (staticToken) { return staticToken; }
  throw new Error("Set SHOPIFY_STORE and either (SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET) or SHOPIFY_ACCESS_TOKEN in .env");
}

async function main() {
  const env = loadEnv();
  const store = normalizeStore(env.SHOPIFY_STORE || env.SHOPIFY_SHOP || "");
  if (!store) {
    console.error("Set SHOPIFY_STORE (or SHOPIFY_SHOP) in .env");
    process.exit(1);
  }
  const token = await getToken(env);
  if (!token) {
    console.error("Could not get access token.");
    process.exit(1);
  }

  const url = `https://${store}/admin/api/2024-10/graphql.json`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({ query: "{ shop { name } }" }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("Shopify API error:", res.status, text);
    process.exit(1);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    console.error("GraphQL errors:", JSON.stringify(json.errors, null, 2));
    process.exit(1);
  }

  const shopName = json.data?.shop?.name ?? "Store";
  console.log("Shopify connection OK. Shop:", shopName);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
