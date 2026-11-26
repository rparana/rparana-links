# ADR 003: Client-Side-Only QR Code Generation

- **Status:** Proposed
- **Date:** 2026-11-26

## Context

To make sharing short links (`rparana.me/<slug>`) easier across mobile devices, presentations, and printed materials, the admin dashboard should support previewing and downloading QR codes.

## Decision

1. **100% Client-Side Processing:** QR code image/SVG generation will be performed exclusively in the browser within the Vue 3 application using a lightweight library with no external runtime dependencies (e.g., `qrcode` or `qrcode.vue`), encoding the short URL (`https://rparana.me/${slug}`).
2. **No Backend Persistence:** No QR images will be stored in Workers KV or object storage (such as Cloudflare R2), and no additional endpoints will be added to Pages Functions.

## Consequences

### Positive
- Zero storage consumption and zero Edge Function invocations.
- Instant generation and immediate PNG/SVG download directly from the browser.

### Negative
- Marginally increases the `/admin` static bundle size (~10–15 KB gzipped), which has no impact on the performance of the public redirect route.
