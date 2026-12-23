import { describe, expect, it } from 'vitest';
import { asOwner, call } from './helpers';

describe('app shell', () => {
  it('shows the login page at the home URL, and the admin UI once logged in', async () => {
    const home = await call('/');
    expect(home.status).toBe(200);
    expect(await home.text()).toContain('action="/api/login"');
    expect((await call('/admin/')).headers.get('location')).toBe('/');

    const owner = await asOwner();
    expect((await owner('/')).headers.get('location')).toBe('/admin/');
    expect(await (await owner('/admin/')).text()).toContain('<title>SEES Links</title>');
  });

  it.each(['/no-such-slug', '/no/such/path', '/admin/nope.js'])(
    'shows the branded 404 page for %s',
    async (path) => {
      const res = await call(path);
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(await res.text()).toContain('SEES logo');
    },
  );

  it.each([
    ['GET', '/api/me'],
    ['GET', '/api/links'],
    ['POST', '/api/links'],
    ['DELETE', '/api/people/a@example.com'],
    ['GET', '/api/anything'],
  ])('refuses %s %s without a login', async (method, path) => {
    const res = await call(path, { method });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'unauthorized' });
  });

  it('sends plain http visitors to https', async () => {
    const res = await call('/dinner?a=1', { headers: { 'x-forwarded-proto': 'http' } });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://go.seesunilag.com/dinner?a=1');
  });
});
