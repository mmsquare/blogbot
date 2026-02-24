import { NextResponse } from "next/server";

const store = (process.env.SHOPIFY_STORE ?? process.env.SHOPIFY_SHOP ?? "").trim().toLowerCase();

export async function GET() {
  if (!store) {
    return NextResponse.json({ adminUrl: null });
  }
  const host = store.includes("myshopify.com") ? store : `${store}.myshopify.com`;
  return NextResponse.json({ adminUrl: `https://${host}/admin` });
}
