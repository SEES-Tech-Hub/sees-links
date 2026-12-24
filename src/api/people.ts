import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { auditIfChanged } from '../lib/audit';
import { randomPassword, sha256 } from '../lib/crypto';
import { findUser, normalizeEmail, ownerEmail } from '../lib/people';

interface PersonRow {
  email: string;
  added_by: string;
  added_at: string;
}

const EMAIL_MAX = 254;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ownerOnly = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get('user').role !== 'owner') {
    return c.json({ error: 'forbidden', message: 'Only the owner can see and manage people.' }, 403);
  }
  await next();
});

/** Mounted at /api/people, behind requireUser. Owner only (PRD P1-P6). */
export const people = new Hono<AppEnv>();
people.use(ownerOnly);

people.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'select email, added_by, added_at from people order by added_at, email',
  ).all<PersonRow>();
  const owner = { email: ownerEmail(c.env), role: 'owner', added_by: null, added_at: null };
  return c.json({ people: [owner, ...results.map((row) => ({ ...row, role: 'admin' }))] });
});

// The response is the only time the new person's password is ever shown.
people.post('/', async (c) => {
  const body = await c.req.json<{ email?: unknown } | null>().catch(() => null);
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
  if (email.length > EMAIL_MAX || !EMAIL.test(email)) {
    return c.json(
      { error: 'invalid_email', message: "That doesn't look like a valid email address." },
      400,
    );
  }
  const taken = () =>
    c.json({ error: 'already_has_access', message: 'That email already has access.' }, 409);
  if (await findUser(c.env, email)) return taken();

  const password = randomPassword();
  const actor = c.get('user').email;
  const [added] = await c.env.DB.batch<PersonRow>([
    c.env.DB.prepare(
      `insert into people (email, password_hash, added_by) values (?, ?, ?)
       on conflict do nothing returning email, added_by, added_at`,
    ).bind(email, await sha256(password), actor),
    auditIfChanged(c.env, actor, 'person_added', email),
  ]);
  const [row] = added.results;
  return row ? c.json({ ...row, role: 'admin', password }, 201) : taken();
});

people.delete('/:email', async (c) => {
  const email = normalizeEmail(c.req.param('email'));
  if (email === ownerEmail(c.env)) {
    return c.json({ error: 'cannot_remove_owner', message: "The owner can't be removed." }, 400);
  }
  const [removed] = await c.env.DB.batch([
    c.env.DB.prepare('delete from people where email = ?').bind(email),
    auditIfChanged(c.env, c.get('user').email, 'person_removed', email),
    c.env.DB.prepare('delete from sessions where email = ?').bind(email),
  ]);
  if (removed.meta.changes === 0) {
    return c.json({ error: 'not_found', message: "That person doesn't have access." }, 404);
  }
  return c.body(null, 204);
});
