import { describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/[[path]].js';
import {
  onRequestDelete,
  onRequestGet,
  onRequestPost,
} from '../functions/api/links.js';
import { parseLinkRecord } from '../functions/_lib/kv-link.js';

function createMockKV(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value) {
      store.set(key, value);
    },
    async delete(key) {
      store.delete(key);
    },
    async list() {
      return {
        keys: Array.from(store.keys()).map((name) => ({ name })),
        list_complete: true,
      };
    },
  };
}

describe('KV record parser (functions/_lib/kv-link.js)', () => {
  it('parses JSON schema records', () => {
    const record = parseLinkRecord(
      JSON.stringify({
        url: 'https://github.com/rparana',
        clicks: 42,
        createdAt: '2026-11-26T18:00:00Z',
      })
    );
    expect(record).toEqual({
      url: 'https://github.com/rparana',
      clicks: 42,
      createdAt: '2026-11-26T18:00:00Z',
    });
  });

  it('falls back gracefully for legacy plain-string URLs', () => {
    const record = parseLinkRecord('https://github.com/rparana');
    expect(record).toEqual({
      url: 'https://github.com/rparana',
      clicks: 0,
      createdAt: null,
    });
  });
});

describe('Edge redirect middleware (functions/[[path]].js)', () => {
  it('redirects root / with 301 to portfolio', async () => {
    const res = await onRequest({
      request: new Request('https://rparana.me/'),
      env: { LINKS_KV: createMockKV() },
      next: vi.fn(),
      waitUntil: vi.fn(),
    });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://rafaelparana.me/');
  });

  it('redirects unknown slug with 301 to portfolio', async () => {
    const res = await onRequest({
      request: new Request('https://rparana.me/nao-existe'),
      env: { LINKS_KV: createMockKV() },
      next: vi.fn(),
      waitUntil: vi.fn(),
    });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://rafaelparana.me/');
  });

  it('redirects known JSON slug with 302 and increments clicks via waitUntil', async () => {
    const kv = createMockKV({
      github: JSON.stringify({
        url: 'https://github.com/rparana',
        clicks: 5,
        createdAt: '2026-11-26T18:00:00Z',
      }),
    });
    const waitUntil = vi.fn();

    const res = await onRequest({
      request: new Request('https://rparana.me/github/'),
      env: { LINKS_KV: kv },
      next: vi.fn(),
      waitUntil,
    });

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://github.com/rparana');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(waitUntil).toHaveBeenCalledTimes(1);

    await waitUntil.mock.calls[0][0];
    const updated = JSON.parse(await kv.get('github'));
    expect(updated).toEqual({
      url: 'https://github.com/rparana',
      clicks: 6,
      createdAt: '2026-11-26T18:00:00Z',
    });
  });

  it('redirects legacy plain-string slug and upgrades it asynchronously', async () => {
    const kv = createMockKV({
      legacy: 'https://example.com/legacy',
    });
    const waitUntil = vi.fn();

    const res = await onRequest({
      request: new Request('https://rparana.me/legacy'),
      env: { LINKS_KV: kv },
      next: vi.fn(),
      waitUntil,
    });

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://example.com/legacy');
    expect(waitUntil).toHaveBeenCalledTimes(1);

    await waitUntil.mock.calls[0][0];
    const updated = JSON.parse(await kv.get('legacy'));
    expect(updated.url).toBe('https://example.com/legacy');
    expect(updated.clicks).toBe(1);
    expect(typeof updated.createdAt).toBe('string');
  });

  it('passes /admin and /api/ requests through to context.next()', async () => {
    const next = vi.fn().mockResolvedValue(new Response('ok'));
    await onRequest({
      request: new Request('https://rparana.me/admin'),
      env: { LINKS_KV: createMockKV() },
      next,
      waitUntil: vi.fn(),
    });
    await onRequest({
      request: new Request('https://rparana.me/api/links'),
      env: { LINKS_KV: createMockKV() },
      next,
      waitUntil: vi.fn(),
    });
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('REST API (functions/api/links.js)', () => {
  it('lists both JSON and legacy plain-string links sorted by slug', async () => {
    const env = {
      LINKS_KV: createMockKV({
        linkedin: 'https://linkedin.com/in/rparana',
        github: JSON.stringify({
          url: 'https://github.com/rparana',
          clicks: 12,
          createdAt: '2026-11-26T18:00:00Z',
        }),
      }),
    };
    const res = await onRequestGet({ env });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      {
        slug: 'github',
        url: 'https://github.com/rparana',
        clicks: 12,
        createdAt: '2026-11-26T18:00:00Z',
      },
      {
        slug: 'linkedin',
        url: 'https://linkedin.com/in/rparana',
        clicks: 0,
        createdAt: null,
      },
    ]);
  });

  it('creates a new link with POST and initializes clicks=0 and createdAt', async () => {
    const env = { LINKS_KV: createMockKV() };
    const res = await onRequestPost({
      request: new Request('https://rparana.me/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: ' /GitHub/ ',
          url: 'https://github.com/rparana',
        }),
      }),
      env,
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.slug).toBe('github');
    expect(body.url).toBe('https://github.com/rparana');
    expect(body.clicks).toBe(0);
    expect(typeof body.createdAt).toBe('string');

    const stored = JSON.parse(await env.LINKS_KV.get('github'));
    expect(stored).toEqual({
      url: 'https://github.com/rparana',
      clicks: 0,
      createdAt: body.createdAt,
    });
  });

  it('preserves existing clicks and createdAt when updating an existing slug', async () => {
    const env = {
      LINKS_KV: createMockKV({
        github: JSON.stringify({
          url: 'https://github.com/old',
          clicks: 27,
          createdAt: '2026-11-20T10:00:00Z',
        }),
      }),
    };
    const res = await onRequestPost({
      request: new Request('https://rparana.me/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'github',
          url: 'https://github.com/rparana',
        }),
      }),
      env,
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      slug: 'github',
      url: 'https://github.com/rparana',
      clicks: 27,
      createdAt: '2026-11-20T10:00:00Z',
    });
  });

  it('rejects reserved slugs admin and api with 400', async () => {
    const env = { LINKS_KV: createMockKV() };
    for (const reserved of ['admin', 'api']) {
      const res = await onRequestPost({
        request: new Request('https://rparana.me/api/links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: reserved,
            url: 'https://example.com',
          }),
        }),
        env,
      });
      expect(res.status).toBe(400);
    }
  });

  it('rejects invalid URLs with 400', async () => {
    const env = { LINKS_KV: createMockKV() };
    const res = await onRequestPost({
      request: new Request('https://rparana.me/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'xss',
          url: 'javascript:alert(1)',
        }),
      }),
      env,
    });
    expect(res.status).toBe(400);
  });

  it('deletes a link with DELETE and returns 200', async () => {
    const env = {
      LINKS_KV: createMockKV({
        github: JSON.stringify({
          url: 'https://github.com/rparana',
          clicks: 3,
          createdAt: '2026-11-26T18:00:00Z',
        }),
      }),
    };
    const res = await onRequestDelete({
      request: new Request('https://rparana.me/api/links?slug=github', {
        method: 'DELETE',
      }),
      env,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(await env.LINKS_KV.get('github')).toBeNull();
  });
});
