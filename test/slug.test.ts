import { describe, it, expect } from 'vitest';
import {
  normalizeCustomSlug,
  isValidTarget,
  randomSlug,
} from '../src/lib/slug';

describe('normalizeCustomSlug', () => {
  it('lowercases, trims, and accepts a valid custom slug', () => {
    expect(normalizeCustomSlug('DINNER')).toEqual({ ok: true, slug: 'dinner' });
    expect(normalizeCustomSlug('  dinner-2026  ')).toEqual({
      ok: true,
      slug: 'dinner-2026',
    });
  });

  it('rejects reserved slugs', () => {
    for (const slug of ['admin', 'api', 'assets', 'favicon.ico', 'robots.txt']) {
      expect(normalizeCustomSlug(slug)).toEqual({
        ok: false,
        error: 'reserved_slug',
      });
    }
  });

  it('rejects invalid characters, empty strings, and slugs over 64 chars', () => {
    expect(normalizeCustomSlug('')).toEqual({ ok: false, error: 'invalid_slug' });
    expect(normalizeCustomSlug('has space')).toEqual({
      ok: false,
      error: 'invalid_slug',
    });
    expect(normalizeCustomSlug('bad_slug!')).toEqual({
      ok: false,
      error: 'invalid_slug',
    });
    expect(normalizeCustomSlug('a'.repeat(65))).toEqual({
      ok: false,
      error: 'invalid_slug',
    });
  });
});

describe('isValidTarget', () => {
  it('allows valid http and https URLs', () => {
    expect(isValidTarget('https://example.com/path?a=1')).toBe(true);
    expect(isValidTarget('http://example.com')).toBe(true);
  });

  it('rejects non-http protocols and malformed URLs', () => {
    expect(isValidTarget('javascript:alert(1)')).toBe(false);
    expect(isValidTarget('ftp://example.com')).toBe(false);
    expect(isValidTarget('not-a-url')).toBe(false);
    expect(isValidTarget('')).toBe(false);
  });

  it('rejects URLs longer than 2048 characters', () => {
    const longUrl = 'https://example.com/' + 'a'.repeat(2040);
    expect(isValidTarget(longUrl)).toBe(false);
  });

  it('rejects self-redirects to go.seesunilag.com', () => {
    expect(isValidTarget('https://go.seesunilag.com/abc')).toBe(false);
    expect(isValidTarget('http://go.seesunilag.com')).toBe(false);
  });
});

describe('randomSlug', () => {
  it('returns a 6-character string of ASCII letters only', () => {
    for (let i = 0; i < 20; i++) {
      const slug = randomSlug();
      expect(slug).toMatch(/^[A-Za-z]{6}$/);
    }
  });
});