import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { linksApi } from '../src/api/links';

type MockLinkRow = {
  slug: string;
  target: string;
  clicks: number;
  last_click: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  disabled: number;
};

// Tiny in-memory D1 mock for unit tests
function createMockApp(
  initialRows: MockLinkRow[] = [],
  userEmail = 'blossom@example.com'
) {
  const rows = initialRows.map((r) => ({ ...r }));

  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => ({
        first: async () => {
          if (sql.includes('WHERE slug = ?')) {
            const slug = args[0] as string;
            return rows.find((r) => r.slug === slug) ?? null;
          }
          return null;
        },
        all: async () => {
          if (sql.includes('WHERE slug LIKE ? OR target LIKE ?')) {
            const raw = (args[0] as string).replace(/%/g, '').toLowerCase();
            const results = rows
              .filter(
                (r) =>
                  r.slug.toLowerCase().includes(raw) ||
                  r.target.toLowerCase().includes(raw)
              )
              .sort((a, b) => b.created_at.localeCompare(a.created_at));
            return { results };
          }
          return { results: rows };
        },
        run: async () => {
          if (sql.startsWith('INSERT INTO links')) {
            const [slug, target, created_by] = args as [string, string, string];
            const now = new Date().toISOString();
            rows.push({
              slug,
              target,
              clicks: 0,
              last_click: null,
              created_by,
              created_at: now,
              updated_at: now,
              disabled: 0,
            });
          } else if (sql.startsWith('UPDATE links')) {
            const slug = args[args.length - 1] as string;
            const row = rows.find((r) => r.slug === slug);
            if (row) {
              let idx = 0;
              if (sql.includes('target = ?')) {
                row.target = args[idx++] as string;
              }
              if (sql.includes('disabled = ?')) {
                row.disabled = args[idx++] as number;
              }
              row.updated_at = new Date().toISOString();
            }
          }
          return { success: true };
        },
      }),
      all: async () => {
        const results = [...rows].sort((a, b) =>
          b.created_at.localeCompare(a.created_at)
        );
        return { results };
      },
    }),
  } as unknown as D1Database;

  // Mini wrapper app that sets userEmail just like Gebrehiwot's Access middleware
  const app = new Hono<{
    Bindings: { DB: D1Database };
    Variables: { userEmail: string };
  }>();
  app.use('*', async (c, next) => {
    c.set('userEmail', userEmail);
    await next();
  });
  app.route('/api/links', linksApi);

  return { app, env: { DB }, rows };
}

describe('GET /api/links', () => {
  it('returns 200 with links newest first', async () => {
    const { app, env } = createMockApp([
      {
        slug: 'old',
        target: 'https://example.com/old',
        clicks: 2,
        last_click: null,
        created_by: 'admin@example.com',
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T10:00:00Z',
        disabled: 0,
      },
      {
        slug: 'dinner',
        target: 'https://forms.gle/abc123',
        clicks: 42,
        last_click: '2026-12-20T14:03:11Z',
        created_by: 'admin@example.com',
        created_at: '2026-12-19T10:00:00Z',
        updated_at: '2026-12-19T10:00:00Z',
        disabled: 0,
      },
    ]);

    const res = await app.request('/api/links', {}, env);
    expect(res.status).toBe(200);

    const data = await res.json<{ links: Array<Record<string, unknown>> }>();
    expect(data.links).toHaveLength(2);
    expect(data.links[0].slug).toBe('dinner');
    expect(data.links[0].url).toBe('https://go.seesunilag.com/dinner');
    expect(data.links[0].disabled).toBe(false);
  });

  it('filters links by ?q= matching slug or target', async () => {
    const { app, env } = createMockApp([
      {
        slug: 'dinner',
        target: 'https://forms.gle/abc123',
        clicks: 0,
        last_click: null,
        created_by: 'admin@example.com',
        created_at: '2026-12-19T10:00:00Z',
        updated_at: '2026-12-19T10:00:00Z',
        disabled: 0,
      },
      {
        slug: 'slides',
        target: 'https://docs.google.com/xyz',
        clicks: 0,
        last_click: null,
        created_by: 'admin@example.com',
        created_at: '2026-12-20T10:00:00Z',
        updated_at: '2026-12-20T10:00:00Z',
        disabled: 0,
      },
    ]);

    const res = await app.request('/api/links?q=forms.gle', {}, env);
    expect(res.status).toBe(200);
    const data = await res.json<{ links: Array<{ slug: string }> }>();
    expect(data.links).toHaveLength(1);
    expect(data.links[0].slug).toBe('dinner');
  });
});

describe('POST /api/links', () => {
  it('returns 201 and creates a custom slug with created_by from middleware', async () => {
    const { app, env } = createMockApp([], 'owner@seesunilag.com');
    const res = await app.request(
      '/api/links',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slug: '  DINNER  ',
          target: 'https://forms.gle/abc123',
          created_by: 'hacker@evil.com', // should be ignored
        }),
      },
      env
    );

    expect(res.status).toBe(201);
    const data = await res.json<Record<string, unknown>>();
    expect(data.slug).toBe('dinner');
    expect(data.url).toBe('https://go.seesunilag.com/dinner');
    expect(data.created_by).toBe('owner@seesunilag.com');
    expect(data.disabled).toBe(false);
  });

  it('returns 201 with a random 6-letter slug when slug is omitted', async () => {
    const { app, env } = createMockApp();
    const res = await app.request(
      '/api/links',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target: 'https://example.com' }),
      },
      env
    );

    expect(res.status).toBe(201);
    const data = await res.json<{ slug: string }>();
    expect(data.slug).toMatch(/^[A-Za-z]{6}$/);
  });

  it('returns 400 invalid_slug for bad slug format', async () => {
    const { app, env } = createMockApp();
    const res = await app.request(
      '/api/links',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slug: 'bad slug!',
          target: 'https://example.com',
        }),
      },
      env
    );

    expect(res.status).toBe(400);
    const data = await res.json<{ error: string; message: string }>();
    expect(data.error).toBe('invalid_slug');
    expect(data.message).toBeTruthy();
  });

  it('returns 400 reserved_slug for reserved names', async () => {
    const { app, env } = createMockApp();
    const res = await app.request(
      '/api/links',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slug: 'admin',
          target: 'https://example.com',
        }),
      },
      env
    );

    expect(res.status).toBe(400);
    const data = await res.json<{ error: string; message: string }>();
    expect(data.error).toBe('reserved_slug');
    expect(data.message).toBeTruthy();
  });

  it('returns 400 invalid_target for invalid target URL', async () => {
    const { app, env } = createMockApp();
    const res = await app.request(
      '/api/links',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slug: 'test',
          target: 'javascript:alert(1)',
        }),
      },
      env
    );

    expect(res.status).toBe(400);
    const data = await res.json<{ error: string; message: string }>();
    expect(data.error).toBe('invalid_target');
    expect(data.message).toBeTruthy();
  });

  it('returns 409 slug_taken when slug already exists', async () => {
    const { app, env } = createMockApp([
      {
        slug: 'dinner',
        target: 'https://forms.gle/abc123',
        clicks: 0,
        last_click: null,
        created_by: 'admin@example.com',
        created_at: '2026-12-19T10:00:00Z',
        updated_at: '2026-12-19T10:00:00Z',
        disabled: 0,
      },
    ]);

    const res = await app.request(
      '/api/links',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slug: 'dinner',
          target: 'https://example.com/other',
        }),
      },
      env
    );

    expect(res.status).toBe(409);
    const data = await res.json<{ error: string; message: string }>();
    expect(data.error).toBe('slug_taken');
    expect(data.message).toBeTruthy();
  });
});

describe('PATCH /api/links/:slug', () => {
  it('returns 200 and updates target and disabled', async () => {
    const { app, env } = createMockApp([
      {
        slug: 'dinner',
        target: 'https://forms.gle/abc123',
        clicks: 4,
        last_click: null,
        created_by: 'admin@example.com',
        created_at: '2026-12-19T10:00:00Z',
        updated_at: '2026-12-19T10:00:00Z',
        disabled: 0,
      },
    ]);

    const res = await app.request(
      '/api/links/dinner',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          target: 'https://example.com/updated',
          disabled: true,
        }),
      },
      env
    );

    expect(res.status).toBe(200);
    const data = await res.json<{ target: string; disabled: boolean }>();
    expect(data.target).toBe('https://example.com/updated');
    expect(data.disabled).toBe(true);
  });

  it('returns 400 invalid_target when updating to an invalid URL', async () => {
    const { app, env } = createMockApp([
      {
        slug: 'dinner',
        target: 'https://forms.gle/abc123',
        clicks: 0,
        last_click: null,
        created_by: 'admin@example.com',
        created_at: '2026-12-19T10:00:00Z',
        updated_at: '2026-12-19T10:00:00Z',
        disabled: 0,
      },
    ]);

    const res = await app.request(
      '/api/links/dinner',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target: 'not-a-url' }),
      },
      env
    );

    expect(res.status).toBe(400);
    const data = await res.json<{ error: string; message: string }>();
    expect(data.error).toBe('invalid_target');
    expect(data.message).toBeTruthy();
  });

  it('returns 404 not_found when slug does not exist', async () => {
    const { app, env } = createMockApp();
    const res = await app.request(
      '/api/links/does-not-exist',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ disabled: true }),
      },
      env
    );

    expect(res.status).toBe(404);
    const data = await res.json<{ error: string; message: string }>();
    expect(data.error).toBe('not_found');
    expect(data.message).toBeTruthy();
  });
});