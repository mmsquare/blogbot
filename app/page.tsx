"use client";

import { useCallback, useEffect, useState, useRef } from "react";

interface Product {
  id: string;
  title: string;
  handle: string;
  thumbnailUrl: string | null;
  price: string | null;
  blogCount: number;
}

interface Blog {
  id: string;
  title: string;
  handle: string;
}

interface ProductsApi {
  products: Product[];
}

interface BlogsApi {
  blogs: {
    edges: Array<{ node: Blog; cursor: string }>;
  };
}

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedBlogId, setSelectedBlogId] = useState<string>("");
  const [productFilter, setProductFilter] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [loadingBlogs, setLoadingBlogs] = useState(false);
  const [draft, setDraft] = useState<{ title: string; bodyHtml: string } | null>(null);
  const [previewMode, setPreviewMode] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [authorName, setAuthorName] = useState("Blogbot");
  const [adminUrl, setAdminUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/shop")
      .then((r) => r.json())
      .then((d) => setAdminUrl(d.adminUrl ?? null))
      .catch(() => {});
  }, []);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const res = await fetch("/api/products");
      if (!res.ok) { throw new Error((await res.json()).error ?? "Failed to load products"); }
      const data: ProductsApi = await res.json();
      setProducts(data.products ?? []);
    } catch (e) {
      setMessage({ type: "err", text: e instanceof Error ? e.message : "Failed to load products" });
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const loadBlogs = useCallback(async () => {
    setLoadingBlogs(true);
    try {
      const res = await fetch("/api/blogs?first=20");
      if (!res.ok) { throw new Error((await res.json()).error ?? "Failed to load blogs"); }
      const data: BlogsApi = await res.json();
      const list = data.blogs.edges.map((e) => e.node);
      setBlogs(list);
      if (!selectedBlogId && list[0]) { setSelectedBlogId(list[0].id); }
    } catch (e) {
      setMessage({ type: "err", text: e instanceof Error ? e.message : "Failed to load blogs" });
    } finally {
      setLoadingBlogs(false);
    }
  }, [selectedBlogId]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);
  useEffect(() => {
    loadBlogs();
  }, [loadBlogs]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredProducts = productFilter.trim()
    ? products.filter(
        (p) =>
          p.title.toLowerCase().includes(productFilter.toLowerCase()) ||
          p.handle.toLowerCase().includes(productFilter.toLowerCase())
      )
    : products;

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else { next.add(id); }
      return next;
    });
  };

  const selectedProducts = products.filter((p) => selectedIds.has(p.id));

  async function handleGenerate() {
    if (selectedIds.size === 0) {
      setMessage({ type: "err", text: "Select at least one product" });
      return;
    }
    setGenerating(true);
    setMessage(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productIds: Array.from(selectedIds) }),
      });
      const data = await res.json();
      if (!res.ok) { throw new Error(data.error ?? "Generate failed"); }
      setDraft({ title: data.title, bodyHtml: data.bodyHtml });
      setPreviewMode(true);
      setMessage({ type: "ok", text: "Draft created. Review preview below, then publish." });
    } catch (e) {
      setMessage({ type: "err", text: e instanceof Error ? e.message : "Generate failed" });
    } finally {
      setGenerating(false);
    }
  }

  async function handlePublish() {
    if (!draft) {
      setMessage({ type: "err", text: "Generate a draft first" });
      return;
    }
    if (!selectedBlogId) {
      setMessage({ type: "err", text: "Select a blog to publish to" });
      return;
    }
    setPublishing(true);
    setMessage(null);
    try {
      const firstProduct = selectedProducts[0];
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blogId: selectedBlogId,
          title: draft.title,
          bodyHtml: draft.bodyHtml,
          authorName,
          heroImageUrl: firstProduct?.thumbnailUrl ?? undefined,
          heroImageAlt: firstProduct?.title ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) { throw new Error(data.error ?? "Publish failed"); }
      setMessage({ type: "ok", text: `Published: ${data.article?.title ?? "Article"}` });
      setDraft(null);
    } catch (e) {
      setMessage({ type: "err", text: e instanceof Error ? e.message : "Publish failed" });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold">Blogbot</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              Pick product(s) → generate post → preview & publish
            </p>
          </div>
          {adminUrl && (
            <a
              href={adminUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg border border-zinc-300 dark:border-zinc-600 px-3 py-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Open Shopify Admin
            </a>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 space-y-6">
        {message && (
          <div
            className={`rounded-lg px-4 py-2 text-sm ${
              message.type === "ok"
                ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200"
                : "bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200"
            }`}
          >
            {message.text}
          </div>
        )}

        <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="font-medium mb-2">1. Pick product(s)</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-2">
            List is sorted by how many existing blogs mention each product (ascending). Select one or more.
          </p>
          <div className="relative" ref={dropdownRef}>
            <input
              type="text"
              placeholder="Search products..."
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              onFocus={() => setDropdownOpen(true)}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 px-3 py-2 text-sm"
            />
            {dropdownOpen && (
              <ul className="absolute z-10 mt-1 w-full max-h-80 overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 shadow-lg">
                {loadingProducts ? (
                  <li className="px-3 py-4 text-sm text-zinc-500">Loading…</li>
                ) : filteredProducts.length === 0 ? (
                  <li className="px-3 py-4 text-sm text-zinc-500">No products</li>
                ) : (
                  filteredProducts.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => toggleProduct(p.id)}
                        className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-lg"
                      >
                        <span className="shrink-0 w-10 h-10 rounded bg-zinc-200 dark:bg-zinc-600 overflow-hidden">
                          {p.thumbnailUrl ? (
                            <img src={p.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                          ) : null}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="font-medium text-sm block truncate">{p.title}</span>
                          <span className="text-xs text-zinc-500">
                            {p.price != null ? `$${p.price}` : "—"} · {p.blogCount} blog{p.blogCount !== 1 ? "s" : ""} mention this
                          </span>
                        </span>
                        {selectedIds.has(p.id) && (
                          <span className="text-emerald-600 dark:text-emerald-400 text-sm">✓</span>
                        )}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
          {selectedProducts.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {selectedProducts.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 px-2.5 py-1 text-sm"
                >
                  {p.thumbnailUrl && (
                    <img src={p.thumbnailUrl} alt="" className="w-5 h-5 rounded object-cover" />
                  )}
                  {p.title}
                  <button
                    type="button"
                    onClick={() => toggleProduct(p.id)}
                    className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                    aria-label="Remove"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="font-medium mb-2">2. Generate blog draft</h2>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || selectedIds.size === 0}
            className="rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
          >
            {generating ? "Generating…" : "Generate post (friendly tone, with images)"}
          </button>
        </section>

        {draft && (
          <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
            <h2 className="font-medium mb-2">3. Review & edit</h2>
            <div className="flex gap-2 mb-3">
              <button
                type="button"
                onClick={() => setPreviewMode(true)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${previewMode ? "bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900" : "bg-zinc-200 dark:bg-zinc-700"}`}
              >
                Preview
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${!previewMode ? "bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900" : "bg-zinc-200 dark:bg-zinc-700"}`}
              >
                HTML
              </button>
            </div>
            <label className="block text-sm text-zinc-500 dark:text-zinc-400 mb-1">Title</label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft((d) => (d ? { ...d, title: e.target.value } : null))}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 px-3 py-2 text-sm mb-3"
            />
            {previewMode ? (
              <div
                className="rounded-lg border border-zinc-200 dark:border-zinc-700 p-4 bg-zinc-50 dark:bg-zinc-800/50 min-h-[200px] [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:text-lg [&_h3]:font-medium [&_h3]:mt-3 [&_p]:mt-2 [&_ul]:mt-2 [&_li]:ml-4"
                dangerouslySetInnerHTML={{ __html: draft.bodyHtml }}
              />
            ) : (
              <>
                <label className="block text-sm text-zinc-500 dark:text-zinc-400 mb-1">Body (HTML)</label>
                <textarea
                  value={draft.bodyHtml}
                  onChange={(e) => setDraft((d) => (d ? { ...d, bodyHtml: e.target.value } : null))}
                  rows={14}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 px-3 py-2 text-sm font-mono"
                />
              </>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="text-sm text-zinc-500 dark:text-zinc-400">Author</label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 px-3 py-1.5 text-sm w-40"
              />
              <span className="text-sm text-zinc-500 dark:text-zinc-400">Publish to blog</span>
              <select
                value={selectedBlogId}
                onChange={(e) => setSelectedBlogId(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 px-3 py-1.5 text-sm"
              >
                {blogs.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing}
                className="rounded-lg bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                {publishing ? "Publishing…" : "Publish to Shopify"}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
