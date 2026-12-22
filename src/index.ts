import { Hono } from 'hono';
import { links } from './api/links';
import { requireUser } from './auth';
import type { AppEnv } from './env';
import { notFoundPage } from './lib/not-found';
import { redirect } from './redirect';

const app = new Hono<AppEnv>();

// Cloudflare Access shows its sign-in page on /admin, so this makes the home
// URL the admin login (PRD R4).
app.get('/', (c) => c.redirect('/admin/', 302));

app.use('/api/*', requireUser);
app.route('/api/links', links);
app.all('/api/*', (c) => c.json({ error: 'not_found', message: 'No such endpoint.' }, 404));

const adminUi = async (c: { env: AppEnv['Bindings']; req: { raw: Request; url: string } }) => {
  const res = await c.env.ASSETS.fetch(c.req.raw);
  return res.status === 404 ? notFoundPage(c.env, c.req.url) : res;
};
app.get('/admin', adminUi);
app.get('/admin/*', adminUi);

app.route('/', redirect);

app.notFound((c) => notFoundPage(c.env, c.req.url));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'internal_error', message: 'Something went wrong. Try again.' }, 500);
});

export default app;
