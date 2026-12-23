import type { Bindings, User } from '../env';
import { sameSecret, sha256 } from './crypto';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const ownerEmail = (env: Bindings) => normalizeEmail(env.OWNER_EMAIL ?? '');

/** The person behind an email, or null if they don't have access. */
export async function findUser(env: Bindings, rawEmail: string): Promise<User | null> {
  const email = normalizeEmail(rawEmail);
  if (!email) return null;
  if (email === ownerEmail(env)) return { email, role: 'owner' };
  const row = await env.DB.prepare('select 1 from people where email = ?').bind(email).first();
  return row ? { email, role: 'admin' } : null;
}

export async function checkPassword(
  env: Bindings,
  rawEmail: string,
  password: string,
): Promise<User | null> {
  const user = await findUser(env, rawEmail);
  if (!user || !password) return null;
  if (user.role === 'owner') {
    return env.OWNER_PASSWORD && (await sameSecret(password, env.OWNER_PASSWORD)) ? user : null;
  }
  const hash = await env.DB.prepare('select password_hash from people where email = ?')
    .bind(user.email)
    .first<string>('password_hash');
  return hash && (await sameSecret(await sha256(password), hash)) ? user : null;
}
