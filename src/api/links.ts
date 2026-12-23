import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';
import { isValidTarget, normalizeCustomSlug, RESERVED_SLUGS, randomSlug } from '../lib/slug';

interface LinkRow {
  slug: string;
  target: string;
  clicks: number;
  last_click: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  disabled: number;
}

const BASE_URL = 'https://go.seesunilag.com';
const COLUMNS = 'slug, target, clicks, last_click, created_by, created_at, updated_at, disabled';

const toLinkJson = (row: LinkRow) => ({
  ...row,
  url: `${BASE_URL}/${row.slug}`,
  disabled: Boolean(row.disabled),
});

const ERRORS = {
  invalid_slug: [400, 'Slugs use letters, numbers and dashes, up to 64 characters.'],
  reserved_slug: [400, 'That slug is reserved. Try another one.'],
  invalid_target: [
    400,
    "The destination must be a web address starting with http:// or https://, and can't point back to go.seesunilag.com.",
  ],
  invalid_request: [400, "That request didn't make sense."],
  slug_taken: [409, 'That slug is taken. Try another one.'],
  not_found: [404, "That link doesn't exist."],
} as const;

function fail(c: Context<AppEnv>, error: keyof typeof ERRORS) {
  const [status, message] = ERRORS[error];
  return c.json({ error, message }, status);
}

/** The cleaned-up URL, safe to put in a Location header, or null if it isn't allowed. */
function parseTarget(value: unknown): string | null {
  const target = typeof value === 'string' ? value.trim() : '';
  return isValidTarget(target) ? new URL(target).href : null;
}

/** Mounted at /api/links, behind requireUser. */
export const links = new Hono<AppEnv>();

links.get('/', async (c) => {
  const q = (c.req.query('q') ?? '').trim().toLowerCase();
  // instr, not LIKE, so "%" and "_" in a search mean themselves.
  const { results } = await c.env.DB.prepare(
    `select ${COLUMNS} from links
     where ?1 = '' or instr(lower(slug), ?1) or instr(lower(target), ?1)
     order by created_at desc, rowid desc`,
  )
    .bind(q)
    .all<LinkRow>();
  return c.json({ links: results.map(toLinkJson) });
});

links.post('/', async (c) => {
  const body = await c.req.json<{ slug?: unknown; target?: unknown } | null>().catch(() => null);
  const target = parseTarget(body?.target);
  if (!target) return fail(c, 'invalid_target');

  // Returns null if the slug is already taken, even by a request made at the same moment.
  const insert = (slug: string) =>
    c.env.DB.prepare(
      `insert into links (slug, target, created_by) values (?, ?, ?)
       on conflict do nothing returning ${COLUMNS}`,
    )
      .bind(slug, target, c.get('user').email)
      .first<LinkRow>();

  const custom = body?.slug ?? '';
  if (custom !== '') {
    if (typeof custom !== 'string') return fail(c, 'invalid_slug');
    const result = normalizeCustomSlug(custom);
    if (!result.ok) return fail(c, result.error);
    const row = await insert(result.slug);
    return row ? c.json(toLinkJson(row), 201) : fail(c, 'slug_taken');
  }

  // 52^6 is about 20 billion slugs, so even a second try is rare.
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = randomSlug();
    const row = RESERVED_SLUGS.has(slug) ? null : await insert(slug);
    if (row) return c.json(toLinkJson(row), 201);
  }
  throw new Error('No free random slug after 5 tries');
});

links.patch('/:slug', async (c) => {
  const body = await c.req
    .json<{ target?: unknown; disabled?: unknown } | null>()
    .catch(() => null);
  if (!body || (body.disabled !== undefined && typeof body.disabled !== 'boolean')) {
    return fail(c, 'invalid_request');
  }
  const target = body.target === undefined ? null : parseTarget(body.target);
  if (body.target !== undefined && !target) return fail(c, 'invalid_target');

  const row = await c.env.DB.prepare(
    `update links set
       target = coalesce(?, target),
       disabled = coalesce(?, disabled),
       updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
     where slug = ? returning ${COLUMNS}`,
  )
    .bind(target, body.disabled === undefined ? null : Number(body.disabled), c.req.param('slug'))
    .first<LinkRow>();
  return row ? c.json(toLinkJson(row)) : fail(c, 'not_found');
});
