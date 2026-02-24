# Blogbot

Pick a product from your Shopify store → generate a product-review blog post (AI) → review and edit → publish to your Shopify blog.

## Two ways to connect to Shopify

| Approach | How | Best for |
|----------|-----|----------|
| **Dev Dashboard app** | Create app at [dev.shopify.com](https://dev.shopify.com/dashboard), install on store, use **Client ID + Client secret** in `.env` — the app requests an access token automatically ([docs](https://shopify.dev/docs/apps/build/dev-dashboard/get-api-access-tokens)) | Apps created in Dev Dashboard, no copy-paste token |
| **Custom app** (store Admin) | Create app in Shopify Admin → Develop apps, copy **Admin API access token** into `.env` | One store, quick setup |
| **Shopify CLI app** | `npm init @shopify/app@latest`, then log in to Shopify Partners | OAuth, multi-store, app listing, embedded in Admin |

---

## Option A: Create app with Shopify CLI

Shopify’s recommended way is to scaffold an app with the CLI. You **must run this in your own terminal** (it will open a browser to log in to Shopify Partners).

```bash
npm init @shopify/app@latest
```

When prompted:

- **App name**: e.g. `blogbot`
- **Template**: e.g. **Remix** (or another template you prefer)
- **Package manager**: npm

After it finishes, you’ll have a new folder (e.g. `blogbot`) with a full Shopify app (OAuth, optional embedded UI). To add the blogbot flow (pick product → generate blog → review → publish), you’d add the same logic we have here: product/blogs API calls, OpenAI generate, and `articleCreate` publish. The CLI app uses session-based access tokens from OAuth instead of a single token in `.env`.

This repo is the **standalone Next.js + custom app** version. If you prefer the CLI app, use the CLI first, then port the code from `app/`, `lib/`, and `app/api/` into the new app’s structure.

---

## Option B: Create a new Shopify custom app (from scratch, no CLI)

Do this in **Shopify Admin** (the app can't be created from this repo; Shopify only creates it in their UI).

1. **Open Develop apps**
   - Go to [Shopify Admin](https://admin.shopify.com) → **Settings** (bottom left) → **Apps and sales channels** → **Develop apps**.
   - If you see "Develop apps for your store", click it. If you don't see "Develop apps", turn on **Develop apps** in Settings first.

2. **Create the app**
   - Click **Create an app** → **Create app manually**.
   - Name it **blogbot** (or any name). Click **Create app**.

3. **Configure Admin API scopes**
   - Open the app → **Configuration** tab → **Admin API integration** → **Edit**.
   - Under **Admin API access scopes**, enable:
     - **Read products** (`read_products`)
     - **Read content** (`read_content`)
     - **Write content** (`write_content`) _or_ **Write online store pages** (`write_online_store_pages`)
   - Click **Save**.

4. **Install the app and get the token**
   - Go to the **API credentials** tab (or **Configuration** → **Admin API access token**).
   - Click **Install app** (if you see it). Approve the scopes.
   - Under **Admin API access token**, click **Reveal token once** and **copy the token** (often starts with `shpat_`). Save it somewhere — Shopify shows it only once.

5. **Put credentials in this project**
   - In the blogbot folder, copy `.env.example` to `.env` if you haven't, then set:
     - `SHOPIFY_STORE=e1uhrj-r6.myshopify.com` (your store; no `https://`)
     - `SHOPIFY_ACCESS_TOKEN=<paste the token you just copied>`
     - `OPENAI_API_KEY=<your OpenAI key>`
   - Optional: run `npm run verify-shopify` to confirm the token works.

## Setup (after the app exists)

### 1. Environment

Copy `.env.example` to `.env` and set:

- `SHOPIFY_STORE` – Your store hostname (e.g. `e1uhrj-r6.myshopify.com`) — no `https://`
- **Dev Dashboard app:** `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET` from [Dev Dashboard](https://dev.shopify.com/dashboard) → your app → **Settings**. The app will request an access token automatically (no token to copy).
- **Custom app (store Admin):** `SHOPIFY_ACCESS_TOKEN` – the Admin API access token from the app (reveal once and copy). Do not use Client ID/secret for custom apps.
- `OPENAI_API_KEY` – Your OpenAI API key for blog generation

### 2. Verify Shopify connection (optional)

```bash
npm run verify-shopify
```

If the token and store are correct, you'll see "Shopify connection OK".

### 3. Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Pick a product, click **Generate review blog**, review the draft, then **Publish to Shopify**.

## Open blogbot from the app in Shopify Admin

When you click your installed app in Shopify, Shopify opens the **App URL** you configured. Right now blogbot runs on your machine (`localhost`), which Shopify can't reach. You have two options:

### Option 1: Tunnel (for local development)

Expose your local app with a public HTTPS URL and set it as the app's URL:

1. **Start blogbot:** `npm run dev` (leave it running).
2. **Start a tunnel** in another terminal:
   ```bash
   npx ngrok http 3000
   ```
   Copy the **HTTPS** URL ngrok shows (e.g. `https://abc123.ngrok-free.app`).
3. **Set the App URL in Dev Dashboard:**
   - Go to [Dev Dashboard](https://dev.shopify.com/dashboard) → your app.
   - Open **Configuration** or **App setup** → find **App URL** (or **Application URL**).
   - Set it to your ngrok URL (e.g. `https://abc123.ngrok-free.app`). Save.
4. In Shopify Admin, open **Apps** and click your app. You should be taken to blogbot via the tunnel.

Each time you restart ngrok you get a new URL; update the App URL in the dashboard if needed (or use a fixed subdomain with a paid ngrok plan).

### Option 2: Deploy blogbot (always-on, no tunnel)

Deploy this repo to a host (e.g. [Vercel](https://vercel.com)) so blogbot has a stable public URL:

1. Push the repo to GitHub (ensure `.env` is not committed; add env vars in the host’s dashboard).
2. In Vercel: **Add New Project** → import the repo → set **Root Directory** to `blogbot` (if the repo is the parent). Add environment variables: `SHOPIFY_STORE`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `OPENAI_API_KEY`.
3. Deploy. Copy the project URL (e.g. `https://blogbot-xxx.vercel.app`).
4. In [Dev Dashboard](https://dev.shopify.com/dashboard) → your app → **App URL**, set that URL and save.
5. In Shopify Admin, open **Apps** → your app. It will open the deployed blogbot.

Either way, after the App URL points to blogbot, clicking the app in Shopify Admin opens blogbot in the browser (same flow: pick product → generate → review → publish).

## Project layout

- `app/page.tsx` – Main UI (product picker, generate, review, publish)
- `app/api/products/` – GET products from Shopify
- `app/api/blogs/` – GET blogs from Shopify
- `app/api/generate/` – POST: generate draft via OpenAI
- `app/api/publish/` – POST: create article in Shopify
- `lib/shopify.ts` – Shopify GraphQL client
- `lib/openai.ts` – OpenAI blog generation
