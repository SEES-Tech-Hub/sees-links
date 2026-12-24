import { type Context, Hono } from 'hono';
import { analytics } from './api/analytics';
import { auditLog } from './api/audit';
import { links } from './api/links';
import { people } from './api/people';
import { auth, currentUser, requireUser, sameOriginOnly } from './auth';
import type { AppEnv } from './env';
import { notFoundPage } from './lib/not-found';
import { redirect } from './redirect';

const app = new Hono<AppEnv>();

// Passwords must never travel over plain http. Cloudflare sets this header in
// production; it's missing in local dev, which has no https.
app.use(async (c, next) => {
  if (c.req.header('x-forwarded-proto') === 'http') {
    const url = new URL(c.req.url);
    url.protocol = 'https:';
    return c.redirect(url.href, 301);
  }
  await next();
});

/** Serves a built file. Pages are never cached or shown in another site's frame. */
async function asset(c: Context<AppEnv>, path = c.req.path): Promise<Response> {
  const file = await c.env.ASSETS.fetch(new URL(path, c.req.url));
  if (file.status === 404) return notFoundPage(c.env, c.req.url);
  const res = new Response(file.body, file);
  // Built files have a hash in their name, so browsers can keep them for good.
  if (path.startsWith('/admin/assets/')) {
    res.headers.set('cache-control', 'public, max-age=31536000, immutable');
  }
  if (res.headers.get('content-type')?.includes('text/html')) {
    res.headers.set('cache-control', 'no-store');
    res.headers.set('x-frame-options', 'DENY');
  }
  return res;
}

// The home URL is the login page (PRD R4).
app.get('/', async (c) =>
  (await currentUser(c)) ? c.redirect('/admin/', 302) : asset(c, '/login'),
);

app.use('/api/*', sameOriginOnly);
app.route('/api', auth);
app.use('/api/*', requireUser);
app.get('/api/me', (c) => c.json(c.get('user')));
app.route('/api/links', links);
app.route('/api/people', people);
app.route('/api/analytics', analytics);
app.route('/api/audit', auditLog);
app.all('/api/*', (c) => c.json({ error: 'not_found', message: 'No such endpoint.' }, 404));

app.get('/admin', (c) => c.redirect('/admin/', 302));
app.get('/admin/', async (c) => ((await currentUser(c)) ? asset(c) : c.redirect('/', 302)));
app.get('/admin/*', (c) => asset(c));

app.route('/', redirect);

app.notFound((c) => notFoundPage(c.env, c.req.url));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'internal_error', message: 'Something went wrong. Try again.' }, 500);
});

export default app;
