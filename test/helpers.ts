import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import app from '../src/index';

export const ORIGIN = 'https://go.seesunilag.com';

export const call = (path: string, init?: RequestInit, bindings: object = env) =>
  app.request(`${ORIGIN}${path}`, init, bindings);

let visitors = 0;

/** Submits the login form. Each call comes from a new IP unless one is given. */
export const login = (email: string, password: string, ip = `ip-${++visitors}`) =>
  call('/api/login', {
    method: 'POST',
    body: new URLSearchParams({ email, password }),
    headers: { 'cf-connecting-ip': ip },
  });

export const cookieFrom = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0];

/** Logs in and returns a `call` that sends the session cookie. */
export async function as(email: string, password: string) {
  const cookie = cookieFrom(await login(email, password));
  return (path: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) =>
    call(path, { method, headers: { cookie, ...headers }, body: body ? JSON.stringify(body) : undefined });
}

export const asOwner = () => as('owner@example.com', 'owner-password');

export const PHONE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';

/** Opens a short link like a person would, and waits for the click to be saved. */
export async function open(path: string, headers: Record<string, string> = {}, method = 'GET') {
  const ctx = createExecutionContext();
  const init = {
    method,
    headers: { 'user-agent': PHONE, ...headers },
    cf: { country: 'NG', city: 'Lagos' },
  };
  const res = await app.fetch(new Request(`${ORIGIN}${path}`, init as RequestInit), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}
