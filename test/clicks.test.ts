import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { dayStart, lastDays } from '../src/api/analytics';
import { browserOf, deviceOf, isRealClick, osOf, sourceOf } from '../src/lib/clicks';
import { as, asOwner, open, PHONE } from './helpers';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36';

const clicks = async () =>
  (await env.DB.prepare('select * from clicks order by id').all<Record<string, unknown>>()).results;

beforeEach(async () => {
  await env.DB.batch(
    ['links', 'clicks', 'visitor_salts'].map((table) => env.DB.prepare(`delete from ${table}`)),
  );
  await env.DB.prepare(
    `insert into links (slug, target, created_by) values
     ('dinner', 'https://example.com/d', 'a@example.com'), ('form', 'https://example.com/f', 'a@example.com')`,
  ).run();
});

describe('recording clicks', () => {
  it('saves the details but never the IP address', async () => {
    await open('/DINNER?qr', {
      'cf-connecting-ip': '102.89.1.2',
      referer: 'https://www.instagram.com/p/abc?secret=1',
    });
    const [click] = await clicks();
    expect(click).toMatchObject({
      slug: 'dinner',
      country: 'NG',
      city: 'Lagos',
      device: 'phone',
      os: 'Android',
      browser: 'Chrome',
      source: 'instagram.com',
      qr: 1,
    });
    expect(click.visitor).toMatch(/^[0-9a-f]{16}$/);
    expect(JSON.stringify(click)).not.toMatch(/102\.89|secret/);
  });

  it('gives a visitor the same code all day, and a different one after the salt changes', async () => {
    const ip = { 'cf-connecting-ip': '102.89.1.2' };
    await open('/dinner', ip);
    await open('/form', ip);
    await open('/dinner', { 'cf-connecting-ip': '102.89.9.9' });
    await env.DB.prepare("update visitor_salts set day = '2020-01-01'").run();
    await open('/dinner', ip);
    const codes = (await clicks()).map((click) => click.visitor);
    expect(codes[0]).toBe(codes[1]);
    expect(new Set(codes).size).toBe(3);
    const salts = await env.DB.prepare('select day from visitor_salts').all();
    expect(salts.results).toHaveLength(1);
  });

  it.each([
    'WhatsApp/2.23.20.0 A',
    'facebookexternalhit/1.1',
    'Mozilla/5.0 (compatible; Googlebot/2.1)',
    'TelegramBot (like TwitterBot)',
    'curl/8.0',
    '',
  ])('redirects %j without counting it', async (agent) => {
    expect((await open('/dinner', { 'user-agent': agent })).status).toBe(302);
    expect(await clicks()).toEqual([]);
    const link = await env.DB.prepare("select clicks from links where slug = 'dinner'").first();
    expect(link).toEqual({ clicks: 0 });
  });

  it('ignores browsers loading a link ahead of time', () => {
    const headers = { 'user-agent': PHONE, 'sec-purpose': 'prefetch;prerender' };
    expect(isRealClick(new Request('https://x.test/a', { headers }))).toBe(false);
  });

  it('recognises devices, browsers and sources', () => {
    expect([PHONE, IPHONE, WINDOWS].map(deviceOf)).toEqual(['phone', 'phone', 'desktop']);
    expect(deviceOf('Mozilla/5.0 (Linux; Android 13; SM-X200) Safari')).toBe('tablet');
    expect([PHONE, IPHONE, `${WINDOWS} Edg/130.0`, `${IPHONE} Instagram 300`].map(browserOf)).toEqual(
      ['Chrome', 'Safari', 'Edge', 'Instagram'],
    );
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari/605';
    expect([PHONE, IPHONE, IPHONE.replace('iPhone', 'iPad'), WINDOWS, mac, 'Toaster'].map(osOf)).toEqual(
      ['Android', 'iPhone', 'iPad', 'Windows', 'Mac', 'Other'],
    );
    const cubot = { 'user-agent': 'Mozilla/5.0 (Linux; Android 11; CUBOT X50) Chrome/130 Mobile' };
    expect(isRealClick(new Request('https://x.test/a', { headers: cubot }))).toBe(true);
    const from = (referer?: string) => sourceOf(referer, 'go.seesunilag.com');
    expect(from('https://l.instagram.com/?u=x')).toBe('instagram.com');
    expect(from('android-app://com.whatsapp/')).toBe('com.whatsapp');
    expect(from('https://go.seesunilag.com/admin/')).toBeNull();
    expect(from('nonsense')).toBeNull();
    expect(from()).toBeNull();
  });
});

describe('GET /api/analytics', () => {
  const add = (slug: string, at: number, visitor = 'v1', extra = "'NG', null") =>
    env.DB.prepare(
      `insert into clicks (slug, at, visitor, country, source, device, browser)
       values (?, ?, ?, ${extra}, 'phone', 'Chrome')`,
    )
      .bind(slug, at, visitor)
      .run();

  it('puts days on Lagos time', () => {
    const lateUtc = Date.UTC(2026, 11, 23, 23, 30) / 1000; // already 24 Dec in Lagos
    expect(new Date(dayStart(0, lateUtc) * 1000).toISOString()).toBe('2026-12-23T23:00:00.000Z');
    expect(lastDays(7)).toHaveLength(7);
  });

  it('adds everything up, for all links or one', async () => {
    const owner = await asOwner();
    const now = Math.floor(Date.now() / 1000);
    await add('dinner', now, 'v1');
    await add('dinner', now, 'v1', "'GH', 'x.com'");
    await add('dinner', now, 'v2');
    await add('form', now, 'v3');
    await add('dinner', now - 7 * 86_400, 'v4'); // the week before
    const get = async (query: string) =>
      (await owner(`/api/analytics?${query}`)).json<Record<string, never>>();

    const all = await get('days=7');
    expect(all).toMatchObject({
      days: 7,
      totals: { clicks: 4, visitors: 3, qr: 0 },
      previous: { clicks: 1, visitors: 1 },
      countries: [
        { name: 'NG', clicks: 3 },
        { name: 'GH', clicks: 1 },
      ],
      links: [
        { slug: 'dinner', clicks: 3, visitors: 2, disabled: false },
        { slug: 'form', clicks: 1 },
      ],
    });
    expect(all.series).toHaveLength(7);
    expect((all.series as { clicks: number }[]).at(-1)).toMatchObject({ clicks: 4, visitors: 3 });

    const one = await get('days=7&slug=form');
    expect(one).toMatchObject({ totals: { clicks: 1 }, links: [{ slug: 'form' }] });
    expect(await get('days=999&slug=nope')).toMatchObject({
      days: 30,
      totals: { clicks: 0, visitors: 0, qr: 0 },
    });
  });

  it('leaves out the phone type for clicks from before it was recorded', async () => {
    const owner = await asOwner();
    await add('dinner', Math.floor(Date.now() / 1000));
    await open('/dinner');
    const data = await (await owner('/api/analytics')).json<{ systems: object[] }>();
    expect(data.systems).toEqual([{ name: 'Android', clicks: 1 }]);
  });

  it('shows what is happening now, for all links or one', async () => {
    const owner = await asOwner();
    const now = Math.floor(Date.now() / 1000);
    for (let i = 0; i < 6; i++) await add('dinner', now - i);
    await add('form', now - 31 * 60);
    const live = async (query = '') =>
      (await owner(`/api/analytics/live${query}`)).json<{ clicks: number; latest: { at: number }[] }>();
    const all = await live();
    expect(all.clicks).toBe(6);
    expect(all.latest.map((click) => click.at)).toEqual([0, 1, 2, 3, 4].map((i) => now - i));
    expect(JSON.stringify(all)).not.toContain('v1');
    expect(await live('?slug=form')).toMatchObject({ clicks: 0, latest: [{ slug: 'form', qr: false }] });
  });

  it('gives each link its last 14 days', async () => {
    const owner = await asOwner();
    await add('dinner', Math.floor(Date.now() / 1000));
    const { links } = await (await owner('/api/links?q=dinner')).json<{ links: object[] }>();
    expect(links[0]).toMatchObject({ recent: [...Array(13).fill(0), 1] });
  });

  it('exports CSV that is safe to open in Excel', async () => {
    const owner = await asOwner();
    await add('dinner', Math.floor(Date.now() / 1000), 'v1', `'NG', '=cmd"x'`);
    const res = await owner('/api/analytics/export?slug=dinner&days=7');
    expect(res.headers.get('content-disposition')).toContain('sees-links-dinner-7-days.csv');
    const [header, row] = (await res.text()).split('\r\n');
    expect(header).toBe('time,slug,country,city,device,os,browser,source,qr');
    expect(row).toContain(`"'=cmd""x"`);
    expect(row).not.toContain('v1');
  });
});

describe('audit log', () => {
  type Entry = { actor: string; action: string; target: string | null; details: object | null };
  type Log = { entries: Entry[]; more: boolean; actors: string[] };

  it('records changes, and only real ones', async () => {
    const owner = await asOwner();
    await env.DB.prepare('delete from audit_log').run();
    await owner('/api/links', 'POST', { slug: 'new', target: 'https://example.com/1' });
    await owner('/api/links', 'POST', { slug: 'new', target: 'https://example.com/taken' });
    await owner('/api/links/new', 'PATCH', { target: 'https://example.com/2' });
    await owner('/api/links/new', 'PATCH', { target: 'https://example.com/2', disabled: false });
    await owner('/api/links/new', 'PATCH', { disabled: true });
    await owner('/api/links/new', 'PATCH', { disabled: false });
    await owner('/api/links/missing', 'PATCH', { disabled: true });
    const added = await owner('/api/people', 'POST', { email: 'log@example.com' });
    const { password } = await added.json<{ password: string }>();
    await owner('/api/people', 'POST', { email: 'log@example.com' });

    const admin = await as('log@example.com', password);
    expect((await admin('/api/audit')).status).toBe(403);
    await as('log@example.com', 'wrong-guess');
    await as('my secret password', 'x');
    await owner('/api/people/log%40example.com', 'DELETE');
    await owner('/api/people/log%40example.com', 'DELETE');

    const log = await (await owner('/api/audit')).json<Log>();
    const me = 'owner@example.com';
    expect(log.entries.map((e) => [e.actor, e.action, e.target]).reverse()).toEqual([
      [me, 'link_created', 'new'],
      [me, 'link_edited', 'new'],
      [me, 'link_disabled', 'new'],
      [me, 'link_enabled', 'new'],
      [me, 'person_added', 'log@example.com'],
      ['log@example.com', 'login', null],
      ['log@example.com', 'login_failed', null],
      ['unknown', 'login_failed', null],
      [me, 'person_removed', 'log@example.com'],
    ]);
    expect(log.entries.at(-2)?.details).toEqual({
      from: 'https://example.com/1',
      to: 'https://example.com/2',
    });
    expect(JSON.stringify(log)).not.toMatch(/secret|wrong-guess/);
    expect(JSON.stringify(log)).not.toContain(password);
  });

  it('filters and pages', async () => {
    const owner = await asOwner();
    await env.DB.prepare('delete from audit_log').run();
    const add = env.DB.prepare('insert into audit_log (at, actor, action) values (?, ?, ?)');
    await env.DB.batch([
      add.bind('2026-12-22T23:30:00Z', 'a@example.com', 'login'), // 23 Dec in Lagos
      ...Array.from({ length: 51 }, () => add.bind('2026-12-24T10:00:00Z', 'b@example.com', 'login')),
    ]);
    const get = async (query: string) => (await owner(`/api/audit?${query}`)).json<Log>();
    const page = await get('');
    expect([page.entries.length, page.more]).toEqual([50, true]);
    const last = page.entries.at(-1) as Entry & { id: number };
    expect(await get(`before=${last.id}`)).toMatchObject({ more: false, entries: [{}, {}] });
    expect((await get('from=2026-12-23&to=2026-12-23')).entries).toHaveLength(1);
    expect((await get('actor=a@example.com')).entries).toHaveLength(1);
    expect((await get('action=person_added')).entries).toHaveLength(0);
    expect(page.actors).toEqual(['a@example.com', 'b@example.com']);
  });

  it('needs a login', async () => {
    const visitor = await as('nobody@example.com', 'x');
    for (const path of ['/api/analytics', '/api/analytics/live', '/api/analytics/export', '/api/audit']) {
      expect((await visitor(path)).status).toBe(401);
    }
  });
});
