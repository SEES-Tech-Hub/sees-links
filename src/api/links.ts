import { Hono } from 'hono';
import {
  normalizeCustomSlug,
  isValidTarget,
  randomSlug,
  RESERVED_SLUGS,
} from '../lib/slug';

type Bindings = {
  DB: D1Database;
};

type Variables = {
  userEmail: string; // provided by Gebrehiwot's Access middleware
};

type LinkDbRow = {
  slug: string;
  target: string;
  clicks: number;
  last_click: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  disabled: number;
};

const BASE_URL = 'https://go.seesunilag.com';

function toLinkJson(row: LinkDbRow) {
  return {
    slug: row.slug,
    url: `${BASE_URL}/${row.slug}`,
    target: row.target,
    clicks: row.clicks,
    last_click: row.last_click,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    disabled: Boolean(row.disabled),
  };
}

function apiError(code: string, message: string) {
  return { error: code, message };
}

export const linksApi = new Hono<{ Bindings: Bindings; Variables: Variables }>();

// GET /api/links?q=
linksApi.get('/', async (c) => {
  const q = (c.req.query('q') ?? '').trim();

  if (q) {
    const pattern = `%${q}%`;
    const { results } = await c.env.DB.prepare(
      `SELECT slug, target, clicks, last_click, created_by, created_at, updated_at, disabled
       FROM links
       WHERE slug LIKE ? OR target LIKE ?
       ORDER BY created_at DESC`
    )
      .bind(pattern, pattern)
      .all<LinkDbRow>();

    return c.json({ links: results.map(toLinkJson) }, 200);
  }

  const { results } = await c.env.DB.prepare(
    `SELECT slug, target, clicks, last_click, created_by, created_at, updated_at, disabled
     FROM links
     ORDER BY created_at DESC`
  ).all<LinkDbRow>();

  return c.json({ links: results.map(toLinkJson) }, 200);
});

// POST /api/links
linksApi.post('/', async (c) => {
  const body = await c.req
    .json<{ slug?: string; target?: string }>()
    .catch(() => null);

  if (!body || typeof body.target !== 'string') {
    return c.json(
      apiError('invalid_target', 'A valid target URL is required.'),
      400
    );
  }

  const target = body.target.trim();
  if (!isValidTarget(target)) {
    return c.json(
      apiError('invalid_target', 'Target must be a valid http(s) URL.'),
      400
    );
  }

  const createdBy = c.get('userEmail'); // never taken from request body
  let slug: string;

  if (body.slug !== undefined && body.slug !== '') {
    const result = normalizeCustomSlug(body.slug);
    if (!result.ok) {
      const msg =
        result.error === 'reserved_slug'
          ? 'That slug is reserved and cannot be used.'
          : 'Invalid slug format.';
      return c.json(apiError(result.error, msg), 400);
    }
    slug = result.slug;

    const existing = await c.env.DB.prepare(
      'SELECT slug FROM links WHERE slug = ? LIMIT 1'
    )
      .bind(slug)
      .first();

    if (existing) {
      return c.json(
        apiError('slug_taken', 'That slug is already in use.'),
        409
      );
    }
  } else {
    // Generate a random 6-letter slug that is neither reserved nor already taken
    let candidate = '';
    while (true) {
      const attempt = randomSlug();
      if (RESERVED_SLUGS.has(attempt.toLowerCase())) continue;

      const existing = await c.env.DB.prepare(
        'SELECT slug FROM links WHERE slug = ? LIMIT 1'
      )
        .bind(attempt)
        .first();

      if (!existing) {
        candidate = attempt;
        break;
      }
    }
    slug = candidate;
  }

  await c.env.DB.prepare(
    'INSERT INTO links (slug, target, created_by) VALUES (?, ?, ?)'
  )
    .bind(slug, target, createdBy)
    .run();

  const created = await c.env.DB.prepare(
    `SELECT slug, target, clicks, last_click, created_by, created_at, updated_at, disabled
     FROM links
     WHERE slug = ?
     LIMIT 1`
  )
    .bind(slug)
    .first<LinkDbRow>();

  return c.json(toLinkJson(created!), 201);
});

// PATCH /api/links/:slug
linksApi.patch('/:slug', async (c) => {
  const slug = c.req.param('slug');
  const body = await c.req
    .json<{ target?: string; disabled?: boolean }>()
    .catch(() => null);

  if (!body) {
    return c.json(
      apiError('invalid_target', 'Request body must be valid JSON.'),
      400
    );
  }

  const existing = await c.env.DB.prepare(
    'SELECT slug FROM links WHERE slug = ? LIMIT 1'
  )
    .bind(slug)
    .first();

  if (!existing) {
    return c.json(apiError('not_found', 'Link not found.'), 404);
  }

  const updates: string[] = [];
  const values: unknown[] = [];

  if (body.target !== undefined) {
    const target = typeof body.target === 'string' ? body.target.trim() : '';
    if (!isValidTarget(target)) {
      return c.json(
        apiError('invalid_target', 'Target must be a valid http(s) URL.'),
        400
      );
    }
    updates.push('target = ?');
    values.push(target);
  }

  if (body.disabled !== undefined) {
    updates.push('disabled = ?');
    values.push(body.disabled ? 1 : 0);
  }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    values.push(slug);
    await c.env.DB.prepare(
      `UPDATE links SET ${updates.join(', ')} WHERE slug = ?`
    )
      .bind(...values)
      .run();
  }

  const updated = await c.env.DB.prepare(
    `SELECT slug, target, clicks, last_click, created_by, created_at, updated_at, disabled
     FROM links
     WHERE slug = ?
     LIMIT 1`
  )
    .bind(slug)
    .first<LinkDbRow>();

  return c.json(toLinkJson(updated!), 200);
});