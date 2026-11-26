# PRD: Personal Redirect Manager (`rparana.me`)

**Status:** Approved / Implemented  
**Last Updated:** 2026-11-26  
**Domain:** `rparana.me`  
**Target Stack:** Vue 3 + Vite + Tailwind CSS + Cloudflare Pages Functions + Workers KV  

---

## 1. Project Overview

* **Objective:** Build a lightweight personal URL shortener and redirect manager hosted on `rparana.me`, allowing links to be dynamically created, edited, listed, and deleted through an administrative interface.
* **Architecture Premises:** Zero cost (100% within the Cloudflare Free Tier), low latency at the Edge, and a minimalist Key-Value database.
* **Preserved Fallback Behavior:** Any request to the root (`rparana.me/`) or to non-existent routes must return a `301` redirect to the main portfolio (`https://rafaelparana.me`).

### Scope

* **In Scope (v1):**
  * Edge redirect resolution for registered slugs (`302`) and fallback to `https://rafaelparana.me` (`301`) on root or unknown slugs.
  * REST API in Cloudflare Pages Functions (`GET`, `POST`, `DELETE`) backed by `LINKS_KV`.
  * Vue 3 SPA admin dashboard (`/admin`) to list, search, create, edit, copy, and delete links.
  * Local development configuration via `wrangler.toml` for Workers KV testing.
* **Out of Scope (v1):**
  * Custom authentication logic in application code (fully delegated to Cloudflare Zero Trust / Access).
  * Multi-tenancy, user registration, or relational database analytics.

---

## 2. Tech Stack & Infrastructure

* **Frontend (Admin Dashboard):** Vue 3 (Composition API + `<script setup>`), Vite, Tailwind CSS (fast, responsive styling).
* **Backend / Edge Routing:** Cloudflare Pages Functions (vanilla JavaScript, no heavy external dependencies).
* **Database:** Cloudflare Workers KV (Binding: `LINKS_KV`).
* **Authentication / Security:** Delegated to **Cloudflare Zero Trust (Access)** protecting `/admin/*` and `/api/*` (do not implement manual auth in code).

---

## 3. Expected Directory Structure

```text
/
├── functions/
│   ├── [[path]].js          # Global Edge redirect middleware/handler
│   └── api/
│       └── links.js         # REST endpoints (GET, POST, DELETE) for KV operations
├── src/
│   ├── App.vue              # Single-view admin dashboard interface
│   ├── main.js              # Vue entrypoint
│   └── style.css            # Tailwind CSS import
├── tests/
│   └── functions.test.js    # Unit tests for Edge middleware and REST API
├── index.html               # Vite base HTML
├── package.json
├── vite.config.js           # Must set base: '/admin/' (and outDir: 'dist/admin')
└── wrangler.toml            # Local configuration for Wrangler/KV testing
```

---

## 4. Functional Requirements (FR)

### FR01: Redirect Engine (`functions/[[path]].js`)

* **FR01.1:** Intercept all incoming requests on `rparana.me`.
* **FR01.2:** If `pathname` is `/admin`, starts with `/admin/`, or starts with `/api/`, call `context.next()` to allow loading the Vue admin SPA or executing the API.
* **FR01.3:** Extract `slug` from `pathname` (stripping leading and trailing slashes and lowercasing, e.g., `/linkedin/` -> `linkedin`).
* **FR01.4:** If `slug` is non-empty, query `env.LINKS_KV.get(slug)`:
  * **If found:** Return a `302` redirect to `destinationUrl` with `Cache-Control: no-store` (preventing permanent browser caching if the link is later edited).
* **FR01.5:** If `slug` is empty (root) or not found in KV, return `Response.redirect('https://rafaelparana.me', 301)`.

### FR02: Management API (`functions/api/links.js`)

* **FR02.1 — List Links (`GET /api/links`):**
  * List all keys stored in `LINKS_KV` using `env.LINKS_KV.list()` (handling cursor pagination).
  * Fetch each key's value via `env.LINKS_KV.get(key.name)`.
  * Return JSON sorted alphabetically by `slug` in the format:
    ```json
    [
      { "slug": "github", "url": "https://github.com/rparana" }
    ]
    ```
    with HTTP status `200`.

* **FR02.2 — Create or Update Link (`POST /api/links`):**
  * Accept JSON payload: `{ "slug": "string", "url": "string" }`.
  * **Mandatory validations:**
    * Sanitize `slug` (trim, lowercase, strip leading/trailing slashes; must match `^[a-z0-9-_]{1,64}$`).
    * Reject empty/invalid slugs with HTTP `400`.
    * Block reserved slugs (`admin`, `api`), returning HTTP `400`.
    * Validate `url` using `new URL(url)` requiring `http:` or `https:` protocol; otherwise return HTTP `400`.
  * Persist in KV via `await env.LINKS_KV.put(slug, url)`.
  * Return HTTP `201` with the saved object: `{ "slug": "<slug>", "url": "<url>" }`.

* **FR02.3 — Delete Link (`DELETE /api/links?slug=<slug>`):**
  * Validate presence of the `slug` query param (return HTTP `400` if missing).
  * Remove from KV via `await env.LINKS_KV.delete(slug)`.
  * Return HTTP `200` with `{ "deleted": true }`.

### FR03: Vue 3 Admin Interface (`src/App.vue`)

* **FR03.1:** Configure `vite.config.js` with `base: '/admin/'` and `build.outDir: 'dist/admin'` so build assets do not collide with root-level slugs.
* **FR03.2 — Create/Edit Form:**
  * Text input for **Slug** (displaying visual prefix `rparana.me/`).
  * URL input for **Destination** (`https://...`).
  * Submit button with loading state and visual feedback (toast/alert) for success/error.
* **FR03.3 — Active Links List:**
  * Responsive list/table displaying: Slug, Destination URL (truncated if long), and quick actions.
  * **Item actions:**
    * **Copy Link:** Copies `https://rparana.me/<slug>` to the clipboard with visual feedback (`"Copiado!"`).
    * **Edit:** Populates the form above with the selected item's data for quick overwrite.
    * **Delete:** Prompts a simple confirmation (`confirm()`) and dispatches `DELETE /api/links?slug=<slug>`.
* **FR03.4:** Include an instant local search/filter input by `slug` or destination `url`.

---

## 5. Non-Functional Requirements (NFR)

* **NFR01 (Performance):** No heavy external dependencies in the backend; only Web Standard APIs supported by the Cloudflare Workers Runtime.
* **NFR02 (Local Environment):** Configure `wrangler.toml` with a preview/dev KV namespace (`LINKS_KV`) so the project can run locally via `wrangler pages dev`.
* **NFR03 (UI/UX):** Clean, minimalist design with Dark Mode support (respecting system preference plus a simple toggle) and mobile responsiveness.

---

## 6. Acceptance Criteria (Definition of Done)

1. `npm run build` generates the Vue bundle inside `dist/admin/` without errors, with asset references pointing to `/admin/assets/...`.
2. Accessing `rparana.me/` or `rparana.me/non-existent` returns an HTTP `301` redirect to `https://rafaelparana.me`.
3. Accessing `rparana.me/github` (once registered) returns an HTTP `302` redirect to the configured URL.
4. Accessing `rparana.me/admin` loads the Vue 3 SPA and allows listing, creating, editing, copying, and deleting links persisted in Workers KV.
5. Attempts to create slugs named `admin` or `api` are rejected by the API with HTTP `400`.
