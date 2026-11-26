const PORTFOLIO_URL = 'https://rafaelparana.me';

/**
 * Global Cloudflare Pages Edge middleware for rparana.me redirects.
 * Passes /admin* and /api/* through, redirects known slugs with 302,
 * and falls back to the main portfolio with 301.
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

  const destinationUrl = await context.env.LINKS_KV.get(slug);
  if (destinationUrl) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: destinationUrl,
        'Cache-Control': 'no-store',
      },
    });
  }

  return Response.redirect(PORTFOLIO_URL, 301);
}
