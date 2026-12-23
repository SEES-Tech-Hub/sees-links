import { Hono } from 'hono';
import type { AppEnv } from './env';
import { notFoundPage } from './lib/not-found';

interface LinkRow {
  slug: string;
  target: string;
  disabled: number;
}

/** Short links (PRD R1-R5). Mounted last, so real pages always win. */
export const redirect = new Hono<AppEnv>();

redirect.get('/:slug', async (c) => {
  const slug = c.req.param('slug');

  // An exact match wins, because random slugs like "kQzWbe" are case-sensitive.
  // Otherwise try lowercase, so "/DINNER" still finds "dinner".
  const row = await c.env.DB.prepare(
    `select slug, target, disabled from links
     where slug in (?1, ?2) order by slug = ?1 desc limit 1`,
  )
    .bind(slug, slug.toLowerCase())
    .first<LinkRow>();

  if (!row || row.disabled) return notFoundPage(c.env, c.req.url);

  // Counted in the background, so the redirect never waits for it.
  // HEAD requests are link checkers, not people.
  if (c.req.method === 'GET') {
    c.executionCtx.waitUntil(
      c.env.DB.prepare(
        `update links set clicks = clicks + 1, last_click = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
         where slug = ?`,
      )
        .bind(row.slug)
        .run(),
    );
  }

  c.header('cache-control', 'no-store');
  return c.redirect(row.target, 302);
});
