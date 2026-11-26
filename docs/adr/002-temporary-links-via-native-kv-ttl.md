# ADR 002: Temporary Links Support via Native Workers KV TTL

- **Status:** Proposed
- **Date:** 2026-11-26

## Context

There is a need to share ephemeral links (e.g., tailored resumes for job applications, meeting links, or temporary presentations) that automatically stop working after a specified period, avoiding stale link accumulation and manual cleanup.

## Decision

1. **Use Native Expiration TTL:** Use the native `{ expirationTtl: seconds }` option in `env.LINKS_KV.put(slug, value, options)` instead of building scheduled cleanup routines (Cron Triggers) for expired records.
2. **API Contract (`POST /api/links`):** Accept an optional `ttl` field (in seconds, minimum 60 seconds as required by the Cloudflare KV API) in the JSON payload. When omitted or `null`, the link remains permanent.
3. **Expiration Metadata:** Store the computed `expiresAt` timestamp inside the KV JSON payload so the Vue admin interface can display a countdown or expiration date.

## Consequences

### Positive
- Automatic removal guaranteed by Cloudflare's infrastructure with no garbage-collection code and no extra read/write operations consumed.

### Negative
- Cloudflare enforces a minimum `expirationTtl` of 60 seconds.
- Expired links disappear automatically from `KV.list()` and are not retained for historical lookup after expiration.
