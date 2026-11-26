import { describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/[[path]].js';
import {
  onRequestDelete,
  onRequestGet,
  onRequestPost,
} from '../functions/api/links.js';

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

describe('Edge redirect middleware (functions/[[path]].js)', () => {
  it('redirects root / with 301 to portfolio', async () => {
    const res = await onRequest({
      request: new Request('https://rparana.me/'),
      env: { LINKS_KV: createMockKV() },
      next: vi.fn(),
    });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://rafaelparana.me/');
  });

  it('redirects unknown slug with 301 to portfolio', async () => {
    const res = await onRequest({
      request: new Request('https://rparana.me/nao-existe'),
      env: { LINKS_KV: createMockKV() },
      next: vi.fn(),
    });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://rafaelparana.me/');
  });

  it('redirects known slug with 302 and Cache-Control: no-store', async () => {
    const res = await onRequest({
      request: new Request('https://rparana.me/github/'),
      env: { LINKS_KV: createMockKV({ github: 'https://github.com/rparana' }) },
      next: vi.fn(),
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://github.com/rparana');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('passes /admin and /api/ requests through to context.next()', async () => {
    const next = vi.fn().mockResolvedValue(new Response('ok'));
    await onRequest({
      request: new Request('https://rparana.me/admin'),
      env: { LINKS_KV: createMockKV() },
      next,
    });
    await onRequest({
      request: new Request('https://rparana.me/api/links'),
      env: { LINKS_KV: createMockKV() },
      next,
    });
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('REST API (functions/api/links.js)', () => {
  it('lists all links sorted by slug', async () => {
    const env = {
      LINKS_KV: createMockKV({
        linkedin: 'https://linkedin.com/in/rparana',
        github: 'https://github.com/rparana',
      }),
    };
    const res = await onRequestGet({ env });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { slug: 'github', url: 'https://github.com/rparana' },
      { slug: 'linkedin', url: 'https://linkedin.com/in/rparana' },
    ]);
  });

  it('creates and updates a link with POST and returns 201', async () => {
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
    expect(await res.json()).toEqual({
      slug: 'github',
      url: 'https://github.com/rparana',
    });
    expect(await env.LINKS_KV.get('github')).toBe('https://github.com/rparana');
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
      LINKS_KV: createMockKV({ github: 'https://github.com/rparana' }),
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
