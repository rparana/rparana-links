import { parseLinkRecord } from './_lib/kv-link.js';

const PORTFOLIO_URL = 'https://rafaelparana.me';

/**
 * Global Cloudflare Pages Edge middleware for rparana.me redirects.
 * Passes /admin* and /api/* through, redirects known slugs with 302 while
 * incrementing clicks asynchronously via waitUntil, and falls back to 301.
 */
export async function onRequest(context) {
  const { pathname } = new URL(context.request.url);

  if (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname.startsWith('/api/')
  ) {
    return context.next();
  }

  const slug = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!slug) {
    return Response.redirect(PORTFOLIO_URL, 301);
  }

  const rawValue = await context.env.LINKS_KV.get(slug);
  const record = parseLinkRecord(rawValue);

  if (record) {
    const updatedRecord = {
      url: record.url,
      clicks: record.clicks + 1,
      createdAt: record.createdAt ?? new Date().toISOString(),
    };

    const writePromise = context.env.LINKS_KV.put(
      slug,
      JSON.stringify(updatedRecord)
    );
    if (typeof context.waitUntil === 'function') {
      context.waitUntil(writePromise);
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: record.url,
        'Cache-Control': 'no-store',
      },
    });
  }

  return Response.redirect(PORTFOLIO_URL, 301);
}
