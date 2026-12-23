import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { asOwner, call } from './helpers';

interface Link {
  slug: string;
  target: string;
  disabled: boolean;
  [key: string]: unknown;
}

let api: Awaited<ReturnType<typeof asOwner>>;

beforeEach(async () => {
  await env.DB.prepare('delete from links').run();
  api = await asOwner();
});

const create = (body: unknown) => api('/api/links', 'POST', body);
const list = async (q = '') => {
  const res = await api(`/api/links?q=${encodeURIComponent(q)}`);
  return (await res.json<{ links: Link[] }>()).links.map((link) => link.slug);
};
const outcome = async (res: Response) => [res.status, (await res.json<{ error: string }>()).error];

describe('POST /api/links', () => {
  it('creates a custom link and records who really made it', async () => {
    const res = await create({
      slug: '  Y3-Group ',
      target: ' https://forms.gle/abc123 ',
      created_by: 'hacker@example.com',
    });
    expect(res.status).toBe(201);
    const time = expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(await res.json()).toEqual({
      slug: 'y3-group',
      url: 'https://go.seesunilag.com/y3-group',
      target: 'https://forms.gle/abc123',
      clicks: 0,
      last_click: null,
      created_by: 'owner@example.com',
      created_at: time,
      updated_at: time,
      disabled: false,
    });
  });

  it.each([undefined, '', null])('makes a random slug when slug is %s', async (slug) => {
    const res = await create({ slug, target: 'https://example.com' });
    expect(res.status).toBe(201);
    expect((await res.json<Link>()).slug).toMatch(/^[A-Za-z]{6}$/);
  });

  it.each([
    [{ slug: 'bad slug!', target: 'https://example.com' }, 'invalid_slug'],
    [{ slug: 5, target: 'https://example.com' }, 'invalid_slug'],
    [{ slug: 'admin', target: 'https://example.com' }, 'reserved_slug'],
    [{ slug: 'x', target: 'javascript:alert(1)' }, 'invalid_target'],
    [{ slug: 'x', target: 'https://go.seesunilag.com/dinner' }, 'invalid_target'],
    [{ slug: 'x', target: 'https://go.seesunilag.com./dinner' }, 'invalid_target'],
    [{ slug: 'x' }, 'invalid_target'],
    [undefined, 'invalid_target'],
  ])('rejects %j', async (body, error) => {
    expect(await outcome(await create(body))).toEqual([400, error]);
  });

  it('lets only one of two identical requests win', async () => {
    const body = { slug: 'dinner', target: 'https://example.com' };
    const results = await Promise.all([create(body), create(body)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await outcome(await create({ ...body, slug: 'DINNER' }))).toEqual([409, 'slug_taken']);
  });

  it('stores web addresses in a form that can be redirected to', async () => {
    await create({ slug: 'yoruba', target: 'https://example.com/ẹ̀kọ́' });
    const res = await call('/yoruba', { method: 'HEAD' });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toMatch(/^https:\/\/example\.com\/%E1/);
  });
});

describe('GET /api/links', () => {
  it('lists newest first and searches slugs and targets', async () => {
    await create({ slug: 'first', target: 'https://forms.gle/AAA' });
    await create({ slug: 'second', target: 'https://example.com/100%25' });
    expect(await list()).toEqual(['second', 'first']);
    expect(await list('FIR')).toEqual(['first']);
    expect(await list('forms.gle/aaa')).toEqual(['first']);
    expect(await list('%')).toEqual(['second']);
    expect(await list('nothing')).toEqual([]);
  });
});

describe('PATCH /api/links/:slug', () => {
  it('changes only what was sent', async () => {
    await create({ slug: 'dinner', target: 'https://example.com/a' });
    const patch = async (body: unknown) => {
      const { target, disabled } = await (
        await api('/api/links/dinner', 'PATCH', body)
      ).json<Link>();
      return { target, disabled };
    };
    expect(await patch({ disabled: true })).toEqual({
      target: 'https://example.com/a',
      disabled: true,
    });
    expect((await call('/dinner', { method: 'HEAD' })).status).toBe(404);
    expect(await patch({ target: 'https://example.com/b' })).toEqual({
      target: 'https://example.com/b',
      disabled: true,
    });
    expect(await patch({ disabled: false })).toEqual({
      target: 'https://example.com/b',
      disabled: false,
    });
    const res = await call('/dinner', { method: 'HEAD' });
    expect(res.headers.get('location')).toBe('https://example.com/b');
  });

  it('rejects bad changes', async () => {
    await create({ slug: 'dinner', target: 'https://example.com/a' });
    const patch = async (slug: string, body: unknown) =>
      outcome(await api(`/api/links/${slug}`, 'PATCH', body));
    expect(await patch('dinner', { target: 'nope' })).toEqual([400, 'invalid_target']);
    expect(await patch('dinner', { target: null })).toEqual([400, 'invalid_target']);
    expect(await patch('dinner', { disabled: 'yes' })).toEqual([400, 'invalid_request']);
    expect(await patch('missing', { disabled: true })).toEqual([404, 'not_found']);
  });
});
