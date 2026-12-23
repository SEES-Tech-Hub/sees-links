const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Plain SHA-256. Fine here because everything we store hashed (session tokens
 * and generated passwords) is long and random, so it can't be guessed. Don't
 * use this to store a password that a person chose.
 */
export async function sha256(text: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

/** Compares two secrets without leaking how much of them matched. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  const encoder = new TextEncoder();
  return crypto.subtle.timingSafeEqual(encoder.encode(x), encoder.encode(y));
}

export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

/** 16 characters, about 80 bits. No look-alikes such as l/1 or O/0. */
export function randomPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789@'; // 32 characters, so no bias
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => alphabet[b % 32]).join('');
}
