import { Hono } from 'hono';


type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
};

type LinkRow = {
  id: number;
  target: string;
  disabled: number;
};

export const redirectRoutes = new Hono<{ Bindings: Bindings }>();

// GET / -> redirect straight to /admin
redirectRoutes.get('/', (c) => {
  return c.redirect('/admin', 302);
});

// GET /:slug -> look up in D1, redirect (302) or return 404.html
redirectRoutes.get('/:slug', async (c) => {
  const slug = c.req.param('slug');

  // 1. Exact case match first (for case-sensitive random slugs like "kQzWbe")
  let row = await c.env.DB.prepare(
    'SELECT id, target, disabled FROM links WHERE slug = ? LIMIT 1'
  )
    .bind(slug)
    .first<LinkRow>();

  // 2. Fallback to lowercase (so "DINNER" still finds custom slug "dinner")
  const lowered = slug.toLowerCase();
  if (!row && lowered !== slug) {
    row = await c.env.DB.prepare(
      'SELECT id, target, disabled FROM links WHERE slug = ? LIMIT 1'
    )
      .bind(lowered)
      .first<LinkRow>();
  }

  // 3. Missing or disabled -> serve public/404.html with 404 status
  if (!row || row.disabled === 1) {
    const notFoundUrl = new URL('/404.html', c.req.url);
    const res = await c.env.ASSETS.fetch(notFoundUrl);
    return new Response(res.body, {
      status: 404,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  }

  // 4. Update click stats in the background without delaying the redirect
  c.executionCtx.waitUntil(
    c.env.DB.prepare(
      "UPDATE links SET clicks = clicks + 1, last_click = datetime('now') WHERE id = ?"
    )
      .bind(row.id)
      .run()
  );

  // 5. Send the 302 redirect immediately
  return c.redirect(row.target, 302);
});