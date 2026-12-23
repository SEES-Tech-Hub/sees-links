import { type Context, Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { AppEnv, User } from './env';
import { audit } from './lib/audit';
import { randomToken, sha256 } from './lib/crypto';
import { checkPassword, findUser, normalizeEmail } from './lib/people';

const COOKIE = 'session';
const COOKIE_OPTIONS = { prefix: 'host', path: '/', secure: true } as const;
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const now = () => Math.floor(Date.now() / 1000);

/**
 * Who is making this request, or null. Access is looked up every time, so
 * removing someone locks them out on their next request.
 */
export async function currentUser(c: Context<AppEnv>): Promise<User | null> {
  const token = getCookie(c, COOKIE, 'host');
  if (!token) return null;
  const email = await c.env.DB.prepare(
    'select email from sessions where token_hash = ? and expires_at > ?',
  )
    .bind(await sha256(token), now())
    .first<string>('email');
  return email ? findUser(c.env, email) : null;
}

/**
 * Browsers also send our cookie on requests from sister sites
 * (*.seesunilag.com), so changes are only accepted from our own pages.
 */
export const sameOriginOnly = createMiddleware<AppEnv>(async (c, next) => {
  const site = c.req.header('sec-fetch-site');
  if (c.req.method !== 'GET' && site && site !== 'same-origin') {
    return c.json({ error: 'forbidden', message: 'That request came from another site.' }, 403);
  }
  await next();
});

/** Guards every /api/* route registered after it. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: 'unauthorized', message: 'Log in to continue.' }, 401);
  c.set('user', user);
  await next();
});

/** /api/login and /api/logout. The login page is a plain form, so both redirect. */
export const auth = new Hono<AppEnv>();

auth.post('/login', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const { success } = await c.env.LOGIN_LIMIT.limit({ key: ip });
  if (!success) return c.redirect('/?error=slow_down', 303);

  const form = await c.req.formData().catch(() => new FormData());
  const email = normalizeEmail(String(form.get('email') ?? ''));
  const country = (c.req.raw.cf?.country as string | undefined) ?? null;
  const user = await checkPassword(c.env, email, String(form.get('password') ?? ''));
  if (!user) {
    // People sometimes type a password in the email box, so only emails are kept.
    const actor = /^[^\s@]+@[^\s@]+$/.test(email) ? email.slice(0, 254) : 'unknown';
    await audit(c.env, actor, 'login_failed', null, { country }).run();
    return c.redirect('/?error=wrong', 303);
  }

  const token = randomToken();
  await c.env.DB.batch([
    c.env.DB.prepare('delete from sessions where expires_at <= ?').bind(now()),
    c.env.DB.prepare('insert into sessions (token_hash, email, expires_at) values (?, ?, ?)').bind(
      await sha256(token),
      user.email,
      now() + SESSION_SECONDS,
    ),
    audit(c.env, user.email, 'login', null, { country }),
  ]);
  setCookie(c, COOKIE, token, {
    ...COOKIE_OPTIONS,
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: SESSION_SECONDS,
  });
  return c.redirect('/admin/', 303);
});

auth.get('/logout', async (c) => {
  const token = getCookie(c, COOKIE, 'host');
  if (token) {
    await c.env.DB.prepare('delete from sessions where token_hash = ?')
      .bind(await sha256(token))
      .run();
  }
  deleteCookie(c, COOKIE, COOKIE_OPTIONS);
  return c.redirect('/', 302);
});
