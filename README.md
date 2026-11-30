# `rparana.me` — Personal Link Manager

A lightweight, zero-cost personal URL shortener and redirect manager hosted on `rparana.me`. Built with **Vue 3**, **Vite**, and **Tailwind CSS** for the admin dashboard, and powered by **Cloudflare Pages Functions** + **Workers KV** for low-latency edge redirects.

---

## Overview

- **Edge Redirects (`/:slug`):** Resolves registered short links with `302 Found` (`Cache-Control: no-store`) so destination updates take effect immediately without stale browser caches.
- **Portfolio Fallback (`/` and unknown routes):** Redirects root visits and unregistered slugs with `301 Moved Permanently` to `https://rafaelparana.me`.
- **Admin Dashboard (`/admin`):** Single-page Vue 3 app to list, search, create, edit, copy, and delete redirects, with dark mode support and responsive layout.
- **Zero-Auth Codebase:** Authentication is delegated to **Cloudflare Zero Trust (Access)** protecting `/admin/*` and `/api/*` at the edge.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Vue 3 (`<script setup>`), Vite 6, Tailwind CSS v4 |
| **Edge Runtime & API** | Cloudflare Pages Functions (Web Standard APIs) |
| **Storage** | Cloudflare Workers KV (`LINKS_KV` binding) |
| **Auth / Security** | Cloudflare Zero Trust (Access) |
| **Testing** | Vitest |

---

## Architecture

```text
Request to rparana.me
  │
  ├── /admin or /admin/*  ──► context.next() ──► dist/admin/ (Vue 3 SPA)
  ├── /api/*              ──► context.next() ──► functions/api/links.js (KV REST API)
  ├── /                   ──► 301 Redirect   ──► https://rafaelparana.me
  └── /:slug              ──► LINKS_KV.get(slug)
                                ├── Found     ──► 302 Redirect (Cache-Control: no-store)
                                └── Not Found ──► 301 Redirect to https://rafaelparana.me
```

> **Note on `base: '/admin/'`:** `vite.config.js` sets `base: '/admin/'` and `build.outDir: 'dist/admin'` so Vite's build assets resolve at `/admin/assets/...` on Cloudflare Pages without colliding with root-level short slugs.

---

## Directory Structure

```text
/
├── docs/
│   ├── adr/
│   │   ├── 001-kv-schema-evolution-and-async-click-counting.md
│   │   ├── 002-temporary-links-via-native-kv-ttl.md
│   │   └── 003-client-side-qr-code-generation.md
│   └── PRD.md               # Product Requirements Document
├── functions/
│   ├── [[path]].js          # Global Edge redirect middleware
│   └── api/
│       └── links.js         # REST API (GET, POST, DELETE) backed by LINKS_KV
├── src/
│   ├── App.vue              # Admin dashboard UI
│   ├── main.js              # Vue entrypoint
│   └── style.css            # Tailwind CSS v4 import & dark variant
├── tests/
│   └── functions.test.js    # Unit tests for Edge middleware & REST API
├── index.html               # Vite base HTML
├── package.json
├── vite.config.js           # Configured with base: '/admin/' and outDir: 'dist/admin'
└── wrangler.toml            # Local Wrangler & KV configuration
```

---

## API Contract (`/api/links`)

### `GET /api/links`
Lists all links stored in `LINKS_KV`, sorted alphabetically by `slug`.

- **Response (`200 OK`):**
  ```json
  [
    {
      "slug": "github",
      "url": "https://github.com/rparana",
      "clicks": 12,
      "createdAt": "2026-11-26T18:00:00.000Z"
    }
  ]
  ```

### `POST /api/links`
Creates or overwrites a short link (preserving existing `clicks` and `createdAt` on updates).

- **Request Body:**
  ```json
  { "slug": "github", "url": "https://github.com/rparana" }
  ```
- **Validation Rules:**
  - `slug` is trimmed, lowercased, and stripped of leading/trailing slashes; must match `^[a-z0-9-_]{1,64}$`.
  - Reserved slugs (`admin`, `api`) are rejected with `400 Bad Request`.
  - `url` must be a valid `http://` or `https://` URL; otherwise `400 Bad Request`.
- **Response (`201 Created`):**
  ```json
  {
    "slug": "github",
    "url": "https://github.com/rparana",
    "clicks": 0,
    "createdAt": "2026-11-26T18:00:00.000Z"
  }
  ```

### `DELETE /api/links?slug=<slug>`
Deletes a short link from `LINKS_KV`.

- **Response (`200 OK`):**
  ```json
  { "deleted": true }
  ```
- Returns `400 Bad Request` if the `slug` query parameter is missing.

---

## Local Development

### Prerequisites
- Node.js `>= 20`
- npm

### Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests
npm test

# 3. Build the Vue admin SPA into dist/admin/
npm run build

# 4. Run locally with Cloudflare Pages & simulated Workers KV
npm run pages:dev
```

Once `npm run pages:dev` is running (typically on `http://localhost:8788`):
- Visit `http://localhost:8788/admin` to open the admin dashboard and manage links.
- Visit `http://localhost:8788/` to verify the `301` redirect to `https://rafaelparana.me`.
- Visit `http://localhost:8788/<slug>` to test a `302` redirect.

> For frontend-only UI iteration without Workers, you can also run `npm run dev` (Vite dev server at `/admin/`).

---

## Deployment (Cloudflare Pages)

1. **Create a Workers KV Namespace:**
   - In the Cloudflare Dashboard, go to **Workers & Pages > KV** and create a namespace (e.g., `LINKS_KV`).
   - Update `wrangler.toml` with your production `id` and `preview_id` if deploying via CLI.
2. **Connect to Cloudflare Pages:**
   - Build command: `npm run build`
   - Build output directory: `dist`
3. **Bind the KV Namespace:**
   - In your Pages project **Settings > Functions > KV namespace bindings**, add:
     - Variable name: `LINKS_KV`
     - KV namespace: your created namespace
4. **Protect `/admin` and `/api` with Cloudflare Zero Trust (Access):**
   - In **Zero Trust > Access > Applications**, create a Self-hosted application covering:
     - `rparana.me/admin` (and `rparana.me/admin/*`)
     - `rparana.me/api/*`
   - Configure an Allow policy (e.g., Emails ending in or matching your personal email) so only you can access the dashboard and API.

---

## Architecture Decision Records (ADRs)

- [ADR 001: KV Schema Evolution and Asynchronous Click Counting](docs/adr/001-kv-schema-evolution-and-async-click-counting.md) *(Implemented)*
- [ADR 002: Temporary Links Support via Native Workers KV TTL](docs/adr/002-temporary-links-via-native-kv-ttl.md) *(Proposed)*
- [ADR 003: Client-Side-Only QR Code Generation](docs/adr/003-client-side-qr-code-generation.md) *(Proposed)*

---

## License

This project is licensed under the **MIT License**.
