export const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  'assets',
  'favicon.ico',
  'robots.txt',
]);

const SLUG_REGEX = /^[a-z0-9]{1, 64}$/;
const ALPHABELT = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const MAX_TARGET_LENGTH = 2048;
const SELF_HOST = 'go.seesunilag.com';

export type SlugValidationResult = 
  | {ok: true; slug: string}
  | {ok: false; error: 'invalid_slug' | 'reserved_slug'};

export function normalizeCustomSlug(slug: string): SlugValidationResult {
  const normalized =  slug.trim().toLowerCase();
  if (RESERVED_SLUGS.has(normalized)) {
    return { ok: false, error: 'reserved_slug' };
  }
  if (!SLUG_REGEX.test(normalized)) {
    return { ok: false, error: 'invalid_slug' };
  
  }

  return { ok: true, slug: normalized };
}

 export function isValidTarget(target: string): boolean {
  if (!target || target.length > MAX_TARGET_LENGTH) {
    return false;
  }

  try {
    const parsed = new URL(target);
    const isHttp = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    const isNotSelf = parsed.hostname.toLowerCase() !== SELF_HOST;
    return isHttp && isNotSelf;
  } catch {
    return false;
  }
}


export function randomSlug(): string {
    const array = new Uint32Array(6);
    crypto.getRandomValues(array);
    return Array.from(array, (num) => ALPHABELT[num % ALPHABELT.length]).join('')

}


