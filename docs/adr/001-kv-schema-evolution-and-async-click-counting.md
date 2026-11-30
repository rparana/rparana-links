# ADR 001: KV Schema Evolution and Asynchronous Click Counting

- **Status:** Implemented
- **Date:** 2026-11-26

## Context

Currently, Cloudflare Workers KV stores simple key-value pairs mapping a `slug` (key) to a plain destination URL string (value). To add basic access metrics (click counting) without introducing a relational or analytical database and without penalizing edge redirect latency, we need to evolve both the stored data structure and how writes are performed in KV.

## Decision

1. **KV Schema Change:** Migrate the stored value from a plain string to a serialized JSON object:
   ```json
   {
     "url": "https://destination.com",
     "clicks": 0,
     "createdAt": "2026-11-26T18:00:00Z"
   }
   ```
2. **Backward Compatibility (Graceful Fallback):** On read (`functions/[[path]].js` and `functions/api/links.js`), if `JSON.parse()` fails (legacy records stored as a plain string), the system must treat the raw value directly as `url` and default `clicks` to `0`.
3. **Non-Blocking Write (`waitUntil`):** Incrementing the click counter during a redirect must run asynchronously via `context.waitUntil()`, ensuring the HTTP `302` response is returned to the client immediately without waiting for the `KV.put` write operation.

## Consequences

### Positive
- Zero impact on perceived end-user redirect latency.
- Preserves zero-cost operation within the same KV namespace.
- Transparent migration without breaking existing links.

### Negative
- Due to Workers KV eventual consistency and lack of atomic transactions (read-modify-write), concurrent bursts of clicks on the same link within milliseconds may cause marginal inaccuracy in exact counts—acceptable for personal metrics.
- Each click consumes 1 write operation against the Cloudflare Workers KV Free Tier daily limit (1,000 writes/day).
