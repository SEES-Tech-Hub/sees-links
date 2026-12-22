import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import app from '../src/index';

const get = (path: string, init?: RequestInit) =>
  app.request(`https://go.seesunilag.com${path}`, init, env);

describe('app shell', () => {
  it('sends the home URL to the admin login', async () => {
    const res = await get('/');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/admin/');
  });

  it('serves the admin UI', async () => {
    const res = await get('/admin/');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<title>SEES Links</title>');
  });

  it.each(['/no-such-slug', '/no/such/path', '/admin/nope.js'])(
    'shows the branded 404 page for %s',
    async (path) => {
      const res = await get(path);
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
  ])('refuses %s %s without sign-in', async (method, path) => {
    const res = await get(path, { method });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'unauthorized' });
  });
});
