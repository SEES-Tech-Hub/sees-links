import { describe, it, expect, vi } from 'vitest';
import { redirectRoutes } from '../src/redirect';

type MockLink = {
  id: number;
  slug: string;
  target: string;
  disabled: number;
  clicks: number;
};

function createMockEnv(initialLinks: MockLink[]) {
  const links = initialLinks.map((l) => ({ ...l }));

  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => ({
        first: async () => {
          if (sql.includes('WHERE slug = ?')) {
            const slug = args[0] as string;
            return links.find((l) => l.slug === slug) ?? null;
          }
          return null;
        },
        run: async () => {
          if (sql.includes('UPDATE links')) {
            const id = args[0] as number;
            const row = links.find((l) => l.id === id);
            if (row) row.clicks += 1;
          }
          return { success: true };
        },
      }),
    }),
  } as unknown as D1Database;

  const ASSETS = {
    fetch: vi.fn(
      async () => new Response('<h1>404 Not Found</h1>', { status: 404 })
    ),
  } as unknown as Fetcher;

  const pending: Promise<unknown>[] = [];
  const executionCtx = {
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    },
    passThroughOnException: () => {},
  } as unknown as ExecutionContext;

  return { env: { DB, ASSETS }, executionCtx, links, pending };
}

describe('redirectRoutes', () => {
  it('redirects GET / to /admin with 302', async () => {
    const { env, executionCtx } = createMockEnv([]);
    const res = await redirectRoutes.request('/', {}, env, executionCtx);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/admin');
  });

  it('redirects exact-case matches and increments clicks in waitUntil', async () => {
    const { env, executionCtx, links, pending } = createMockEnv([
      {
        id: 1,
        slug: 'kQzWbe',
        target: 'https://example.com/random',
        disabled: 1,
        clicks: 0,
      },
    ]);

    const res = await redirectRoutes.request('/kQzWbe', {}, env, executionCtx);
    await Promise.all(pending);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://example.com/random');
    expect(links[0].clicks).toBe(1);
  });

  it('falls back to lowercase when exact case misses', async () => {
    const { env, executionCtx, links, pending } = createMockEnv([
      {
        id: 2,
        slug: 'dinner',
        target: 'https://example.com/dinner',
        disabled: 1,
        clicks: 3,
      },
    ]);

    const res = await redirectRoutes.request('/DINNER', {}, env, executionCtx);
    await Promise.all(pending);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://example.com/dinner');
    expect(links[0].clicks).toBe(4);
  });

  it('returns 404 for unknown slugs', async () => {
    const { env, executionCtx } = createMockEnv([]);
    const res = await redirectRoutes.request('/nope', {}, env, executionCtx);

    expect(res.status).toBe(404);
    expect(await res.text()).toContain('404 Not Found');
  });

  it('returns 404 for disabled links and does not increment clicks', async () => {
    const { env, executionCtx, links, pending } = createMockEnv([
      {
        id: 3,
        slug: 'old-event',
        target: 'https://example.com/old',
        disabled: 0,
        clicks: 5,
      },
    ]);

    const res = await redirectRoutes.request('/old-event', {}, env, executionCtx);
    await Promise.all(pending);

    expect(res.status).toBe(404);
    expect(links[0].clicks).toBe(5);
  });
});