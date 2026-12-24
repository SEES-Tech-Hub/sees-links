import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { as, asOwner, call, cookieFrom, login } from './helpers';

const addAdmin = async (email: string) => {
  const owner = await asOwner();
  const res = await owner('/api/people', 'POST', { email });
  expect(res.status).toBe(201);
  return { owner, person: await res.json<{ email: string; password: string }>() };
};

describe('login', () => {
  it('lets the owner in with a safe cookie, and email case does not matter', async () => {
    const res = await login(' Owner@Example.com ', 'owner-password');
    expect(res.headers.get('location')).toBe('/admin/');
    const cookie = res.headers.get('set-cookie') ?? '';
    for (const part of ['__Host-session=', 'HttpOnly', 'Secure', 'SameSite=Lax']) {
      expect(cookie).toContain(part);
    }
    const me = await call('/api/me', { headers: { cookie: cookieFrom(res) } });
    expect(await me.json()).toEqual({ email: 'owner@example.com', role: 'owner' });
  });

  it.each([
    ['owner@example.com', 'nope'],
    ['owner@example.com', ''],
    ['stranger@example.com', 'owner-password'],
    ['', ''],
  ])('refuses %s / %s', async (email, password) => {
    const res = await login(email, password);
    expect(res.headers.get('location')).toBe('/?error=wrong');
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('lets nobody in as owner when the secrets are missing', async () => {
    const bare = { ...env, OWNER_EMAIL: undefined, OWNER_PASSWORD: undefined };
    for (const email of ['', 'owner@example.com']) {
      const body = new URLSearchParams({ email, password: '' });
      const res = await call('/api/login', { method: 'POST', body }, bare);
      expect(res.headers.get('location')).toBe('/?error=wrong');
    }
  });

  it('slows down repeated guesses, even with the right password', async () => {
    for (let i = 0; i < 10; i++) await login('owner@example.com', 'guess', 'attacker');
    const res = await login('owner@example.com', 'owner-password', 'attacker');
    expect(res.headers.get('location')).toBe('/?error=slow_down');
  });

  it('refuses made-up and expired sessions', async () => {
    const fake = await call('/api/me', { headers: { cookie: '__Host-session=abc' } });
    expect(fake.status).toBe(401);
    const owner = await asOwner();
    await env.DB.prepare('update sessions set expires_at = 1').run();
    expect((await owner('/api/me')).status).toBe(401);
  });

  it('ends the session on logout', async () => {
    const owner = await asOwner();
    expect((await owner('/api/logout')).headers.get('location')).toBe('/');
    expect((await owner('/api/me')).status).toBe(401);
  });

  it('refuses changes sent from another site', async () => {
    const owner = await asOwner();
    const from = (site: string, email: string) =>
      owner('/api/people', 'POST', { email }, { 'sec-fetch-site': site });
    expect((await from('same-site', 'x1@example.com')).status).toBe(403);
    expect((await from('cross-site', 'x1@example.com')).status).toBe(403);
    expect((await from('same-origin', 'x1@example.com')).status).toBe(201);
  });
});

describe('people', () => {
  it('gives a new admin a working password that is not stored', async () => {
    const { owner, person } = await addAdmin('Ada@Example.com');
    expect(person).toMatchObject({
      email: 'ada@example.com',
      role: 'admin',
      added_by: 'owner@example.com',
    });
    expect(person.password).toMatch(/^[a-z2-9@]{16}$/);

    const admin = await as('ada@example.com', person.password);
    expect(await (await admin('/api/me')).json()).toEqual({
      email: 'ada@example.com',
      role: 'admin',
    });
    const list = await (await owner('/api/people')).text();
    expect(list).toContain('ada@example.com');
    expect(list).not.toContain('password');
    const stored = await env.DB.prepare('select * from people').all();
    expect(JSON.stringify(stored.results)).not.toContain(person.password);
  });

  it('lists the owner first', async () => {
    const { owner } = await addAdmin('list@example.com');
    const { people } = await (await owner('/api/people')).json<{ people: object[] }>();
    expect(people[0]).toEqual({
      email: 'owner@example.com',
      role: 'owner',
      added_by: null,
      added_at: null,
    });
  });

  it('locks a removed person out at once', async () => {
    const { owner, person } = await addAdmin('gone@example.com');
    const admin = await as(person.email, person.password);
    expect((await owner('/api/people/gone%40example.com', 'DELETE')).status).toBe(204);
    expect((await admin('/api/me')).status).toBe(401);
    const again = await login(person.email, person.password);
    expect(again.headers.get('location')).toBe('/?error=wrong');
  });

  it('keeps the People list to the owner', async () => {
    const { person } = await addAdmin('look@example.com');
    const admin = await as(person.email, person.password);
    expect((await admin('/api/people')).status).toBe(403);
    expect((await admin('/api/people', 'POST', { email: 'n@example.com' })).status).toBe(403);
    expect((await admin('/api/people/look%40example.com', 'DELETE')).status).toBe(403);
  });

  it('rejects bad input with the right code', async () => {
    const { owner } = await addAdmin('dup@example.com');
    const add = async (body: unknown) => {
      const res = await owner('/api/people', 'POST', body);
      return [res.status, (await res.json<{ error: string }>()).error];
    };
    expect(await add({ email: 'nope' })).toEqual([400, 'invalid_email']);
    expect(await add({ email: 5 })).toEqual([400, 'invalid_email']);
    expect(await add(undefined)).toEqual([400, 'invalid_email']);
    expect(await add({ email: `${'a'.repeat(250)}@x.com` })).toEqual([400, 'invalid_email']);
    expect(await add({ email: 'DUP@example.com' })).toEqual([409, 'already_has_access']);
    expect(await add({ email: 'owner@example.com' })).toEqual([409, 'already_has_access']);
    expect((await owner('/api/people/owner%40example.com', 'DELETE')).status).toBe(400);
    expect((await owner('/api/people/nobody%40example.com', 'DELETE')).status).toBe(404);
  });
});
