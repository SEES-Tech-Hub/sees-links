import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/index';
import { ORIGIN } from './helpers';

/** Opens a short link and waits for the click to be counted. */
async function open(path: string, method = 'GET') {
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(`${ORIGIN}${path}`, { method }), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

const row = (slug: string) =>
  env.DB.prepare('select clicks, last_click from links where slug = ?')
    .bind(slug)
    .first<{ clicks: number; last_click: string | null }>();

beforeEach(async () => {
  const add = env.DB.prepare(
    `insert into links (slug, target, created_by, disabled) values (?, ?, 'a@example.com', ?)`,
  );
  await env.DB.batch([
    env.DB.prepare('delete from links'),
    add.bind('dinner', 'https://example.com/dinner', 0),
    add.bind('kQzWbe', 'https://example.com/upper', 0),
    add.bind('kqzwbe', 'https://example.com/lower', 0),
    add.bind('AbCdEf', 'https://example.com/random', 0),
    add.bind('old-event', 'https://example.com/old', 1),
  ]);
});

describe('short links', () => {
  it('redirects with a 302 that is not cached, and counts the click', async () => {
    const res = await open('/dinner');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://example.com/dinner');
    expect(res.headers.get('cache-control')).toBe('no-store');
    await open('/dinner');
    const { clicks, last_click } = (await row('dinner')) ?? {};
    expect(clicks).toBe(2);
    expect(last_click).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  });

  it('finds custom slugs in any case and counts them on the real link', async () => {
    expect((await open('/DINNER')).headers.get('location')).toBe('https://example.com/dinner');
    expect((await row('dinner'))?.clicks).toBe(1);
  });

  it('keeps slugs that differ only in case apart', async () => {
    expect((await open('/kQzWbe')).headers.get('location')).toBe('https://example.com/upper');
    expect((await open('/kqzwbe')).headers.get('location')).toBe('https://example.com/lower');
  });

  it.each(['/abcdef', '/nope', '/old-event', '/%00', "/'%20or%201=1"])(
    'shows the 404 page for %s',
    async (path) => {
      const res = await open(path);
      expect(res.status).toBe(404);
      expect(await res.text()).toContain('SEES logo');
    },
  );

  it('does not count disabled links or HEAD requests', async () => {
    await open('/old-event');
    expect((await row('old-event'))?.clicks).toBe(0);
    expect((await open('/dinner', 'HEAD')).status).toBe(302);
    expect((await row('dinner'))?.clicks).toBe(0);
  });
});
