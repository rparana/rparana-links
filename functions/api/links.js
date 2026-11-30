import { parseLinkRecord } from '../_lib/kv-link.js';

const RESERVED_SLUGS = new Set(['admin', 'api']);
const SLUG_PATTERN = /^[a-z0-9-_]{1,64}$/;

/**
 * Creates a JSON Response with the given body and HTTP status.
 */
function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Normalizes a slug by trimming whitespace, stripping slashes, and lowercasing.
 */
function sanitizeSlug(rawSlug) {
  if (typeof rawSlug !== 'string') return '';
  return rawSlug.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
}

/**
 * Validates that a slug is well-formed and not reserved.
 * Returns an error message string, or null if valid.
 */
function validateSlug(slug) {
  if (!slug) {
    return 'Slug é obrigatório.';
  }
  if (RESERVED_SLUGS.has(slug)) {
    return `O slug "${slug}" é reservado e não pode ser utilizado.`;
  }
  if (!SLUG_PATTERN.test(slug)) {
    return 'Slug inválido. Use apenas letras minúsculas, números, hífens ou underscores (máx. 64 caracteres).';
  }
  return null;
}

/**
 * Validates and normalizes an HTTP/HTTPS URL.
 * Returns { valid: true, url } or { valid: false, error }.
 */
function validateDestinationUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'URL de destino é obrigatória.' };
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'A URL deve usar protocolo http:// ou https://.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: 'URL de destino inválida.' };
  }
}

/**
 * GET /api/links — Lists all links stored in LINKS_KV.
 */
export async function onRequestGet({ env }) {
  const keys = [];
  let cursor;

  do {
    const result = await env.LINKS_KV.list(cursor ? { cursor } : undefined);
    keys.push(...result.keys);
    cursor = result.list_complete ? undefined : result.cursor;
  } while (cursor);

  const items = await Promise.all(
    keys.map(async (key) => {
      const record = parseLinkRecord(await env.LINKS_KV.get(key.name));
      return {
        slug: key.name,
        url: record?.url ?? '',
        clicks: record?.clicks ?? 0,
        createdAt: record?.createdAt ?? null,
      };
    })
  );

  items.sort((a, b) => a.slug.localeCompare(b.slug));
  return jsonResponse(items, 200);
}

/**
 * POST /api/links — Creates or updates a link in LINKS_KV,
 * preserving existing clicks and createdAt when updating an existing slug.
 */
export async function onRequestPost({ request, env }) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'Corpo JSON inválido.' }, 400);
  }

  const slug = sanitizeSlug(payload?.slug);
  const slugError = validateSlug(slug);
  if (slugError) {
    return jsonResponse({ error: slugError }, 400);
  }

  const urlCheck = validateDestinationUrl(payload?.url);
  if (!urlCheck.valid) {
    return jsonResponse({ error: urlCheck.error }, 400);
  }

  const existing = parseLinkRecord(await env.LINKS_KV.get(slug));
  const record = {
    url: urlCheck.url,
    clicks: existing ? existing.clicks : 0,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };

  await env.LINKS_KV.put(slug, JSON.stringify(record));
  return jsonResponse({ slug, ...record }, 201);
}

/**
 * DELETE /api/links?slug=<slug> — Removes a link from LINKS_KV.
 */
export async function onRequestDelete({ request, env }) {
  const { searchParams } = new URL(request.url);
  const slug = sanitizeSlug(searchParams.get('slug'));

  if (!slug) {
    return jsonResponse({ error: 'Query param "slug" é obrigatório.' }, 400);
  }

  await env.LINKS_KV.delete(slug);
  return jsonResponse({ deleted: true }, 200);
}
