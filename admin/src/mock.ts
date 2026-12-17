import { ApiError } from './errors';
import { fullUrl } from './format';
import type { Link, Me, Person, Role } from './types';
import type { Api } from './api';

// Mock of the API contract in docs/PLAN.md §3. Kept behaviour-for-behaviour
// faithful so switching to the real API is a config change, not a rewrite.
//
// Test hooks (mock only):
//   - import.meta / setMockRole: preview the owner or admin experience
//   - adding an email starting with "fail@" simulates 502 access_sync_failed

const RESERVED = new Set(['admin', 'api', 'assets', 'favicon.ico', 'robots.txt']);
const OWNER_EMAIL = 'owner@seesunilag.com';
const ADMIN_EMAIL = 'admin@seesunilag.com';
const TARGET_MAX = 2048;
const EMAIL_MAX = 254;

let role: Role = 'owner';
const people = new Map<string, Person>();
const links = new Map<string, Link>();

const HOUR = 3_600_000;
const now = Date.now();
const ago = (ms: number) => new Date(now - ms).toISOString();

function seedLink(
  slug: string,
  target: string,
  opts: { clicks?: number; lastClick?: number | null; createdAgo: number; disabled?: boolean },
): Link {
  const created = ago(opts.createdAgo);
  return {
    slug,
    url: fullUrl(slug),
    target,
    clicks: opts.clicks ?? 0,
    last_click: opts.lastClick == null ? null : ago(opts.lastClick),
    created_by: OWNER_EMAIL,
    created_at: created,
    updated_at: created,
    disabled: opts.disabled ?? false,
  };
}

let seeded = false;

function ensureSeeded(): void {
  if (seeded) return;
  seeded = true;
  links.clear();
  people.clear();
  people.set(ADMIN_EMAIL, {
    email: ADMIN_EMAIL,
    role: 'admin',
    added_by: OWNER_EMAIL,
    added_at: ago(20 * HOUR),
  });
  for (const link of [
    seedLink('dinner', 'https://forms.gle/abc123def456', {
      clicks: 42,
      lastClick: 2 * HOUR,
      createdAgo: 26 * HOUR,
    }),
    seedLink('y3-group', 'https://chat.whatsapp.com/Hx7kQ2mN9pLrT4vW', {
      clicks: 18,
      lastClick: 5 * HOUR,
      createdAgo: 30 * HOUR,
    }),
    seedLink('kQzWbe', 'https://drive.google.com/drive/folders/1aBcDeFgHiJkLmNoPqR', {
      clicks: 7,
      lastClick: 22 * HOUR,
      createdAgo: 48 * HOUR,
    }),
    seedLink('old-form', 'https://forms.gle/oldform987654', {
      clicks: 133,
      lastClick: 96 * HOUR,
      createdAgo: 120 * HOUR,
      disabled: true,
    }),
  ]) {
    links.set(link.slug, link);
  }
}


export function setMockRole(next: Role): void {
  role = next;
}

function currentMe(): Me {
  return role === 'owner'
    ? { email: OWNER_EMAIL, role: 'owner' }
    : { email: ADMIN_EMAIL, role: 'admin' };
}

function fail(status: number, code: string, message: string): never {
  throw new ApiError(status, code, message);
}

const delay = () =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, 140 + Math.random() * 160);
  });

const copy = <T>(value: T): T => structuredClone(value);

function isTaken(slug: string): boolean {
  return links.has(slug);
}

export function normalizeCustomSlug(input: string): string {
  return input.trim().toLowerCase();
}

function validateCustomSlug(slug: string): void {
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) {
    fail(400, 'invalid_slug', 'Slugs use lowercase letters, numbers and dashes, up to 64 characters.');
  }
  if (RESERVED.has(slug)) {
    fail(400, 'reserved_slug', 'That slug is reserved. Try another one.');
  }
}

function validateTarget(target: string): void {
  const value = target.trim();
  if (value.length > TARGET_MAX) {
    fail(
      400,
      'invalid_target',
      `The destination must be ${TARGET_MAX.toLocaleString('en-GB')} characters or fewer.`,
    );
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    fail(400, 'invalid_target', "That destination isn't a valid URL. It must start with http:// or https://.");
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    fail(400, 'invalid_target', 'The destination must start with http:// or https://.');
  }
  if (url.hostname.toLowerCase() === 'go.seesunilag.com') {
    fail(400, 'invalid_target', "The destination can't point back at go.seesunilag.com.");
  }
}

/** 6 letters, A–Z and a–z, using crypto. Retries until it's free and not reserved. */
export function randomSlug(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const limit = 256 - (256 % alphabet.length); // 208, avoids modulo bias
  for (let attempt = 0; attempt < 100; attempt++) {
    let candidate = '';
    while (candidate.length < 6) {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      for (const byte of bytes) {
        if (byte < limit) candidate += alphabet[byte % alphabet.length];
        if (candidate.length === 6) break;
      }
    }
    if (!isTaken(candidate) && !RESERVED.has(candidate)) return candidate;
  }
  fail(500, 'slug_generation_failed', 'Could not generate a slug. Try again.');
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function sortedLinks(): Link[] {
  return [...links.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export const mockApi: Api = {
  async me() {
    ensureSeeded();
    await delay();
    return currentMe();
  },

  async listLinks(q?: string) {
    ensureSeeded();
    await delay();
    const needle = q?.trim().toLowerCase() ?? '';
    const all = sortedLinks();
    const filtered = needle
      ? all.filter(
          (link) =>
            link.slug.toLowerCase().includes(needle) || link.target.toLowerCase().includes(needle),
        )
      : all;
    return copy(filtered);
  },

  async createLink(input) {
    ensureSeeded();
    await delay();
    const me = currentMe();
    const rawSlug = input.slug?.trim() ?? '';
    const target = input.target.trim();

    let slug: string;
    if (rawSlug === '') {
      slug = randomSlug();
    } else {
      slug = normalizeCustomSlug(rawSlug);
      validateCustomSlug(slug);
      if (isTaken(slug)) {
        fail(409, 'slug_taken', 'That slug is taken. Try another one.');
      }
    }
    validateTarget(target);

    const timestamp = new Date().toISOString();
    const link: Link = {
      slug,
      url: fullUrl(slug),
      target,
      clicks: 0,
      last_click: null,
      created_by: me.email,
      created_at: timestamp,
      updated_at: timestamp,
      disabled: false,
    };
    links.set(slug, link);
    return copy(link);
  },

  async updateLink(slug, patch) {
    ensureSeeded();
    await delay();
    const link = links.get(slug);
    if (!link) fail(404, 'not_found', "That link doesn't exist anymore.");
    if (patch.target !== undefined) {
      validateTarget(patch.target);
      link.target = patch.target.trim();
    }
    if (patch.disabled !== undefined) {
      link.disabled = patch.disabled;
    }
    link.updated_at = new Date().toISOString();
    return copy(link);
  },

  async listPeople() {
    ensureSeeded();
    await delay();
    const owner: Person = {
      email: OWNER_EMAIL,
      role: 'owner',
      added_by: null,
      added_at: null,
    };
    const admins = [...people.values()].sort((a, b) =>
      (a.added_at ?? '').localeCompare(b.added_at ?? ''),
    );
    return copy([owner, ...admins]);
  },

  async addPerson(rawEmail) {
    ensureSeeded();
    await delay();
    const me = currentMe();
    if (me.role !== 'owner') fail(403, 'forbidden', 'Only the owner can add or remove people.');
    const email = rawEmail.trim().toLowerCase();
    if (email.length > EMAIL_MAX) {
      fail(400, 'invalid_email', `Email addresses must be ${EMAIL_MAX} characters or fewer.`);
    }
    if (!isEmail(email)) {
      fail(400, 'invalid_email', "That doesn't look like a valid email address.");
    }
    if (email === OWNER_EMAIL || people.has(email)) {
      fail(409, 'already_has_access', 'That email already has access.');
    }
    // Mock-only: lets us exercise the access-sync failure path in the UI.
    if (email.startsWith('fail@')) {
      fail(
        502,
        'access_sync_failed',
        "Couldn't update access in Cloudflare. Nothing was changed. Try again.",
      );
    }
    const person: Person = {
      email,
      role: 'admin',
      added_by: me.email,
      added_at: new Date().toISOString(),
    };
    people.set(email, person);
    return copy(person);
  },

  async removePerson(rawEmail) {
    ensureSeeded();
    await delay();
    const me = currentMe();
    if (me.role !== 'owner') fail(403, 'forbidden', 'Only the owner can add or remove people.');
    const email = rawEmail.trim().toLowerCase();
    if (email === OWNER_EMAIL) {
      fail(400, 'cannot_remove_owner', "The owner can't be removed.");
    }
    if (!people.has(email)) fail(404, 'not_found', 'That person no longer has access.');
    people.delete(email);
  },
};
