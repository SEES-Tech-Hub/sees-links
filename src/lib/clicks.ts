import type { Bindings } from '../env';
import { randomToken, sha256 } from './crypto';

/**
 * Link previews, crawlers and scripts. WhatsApp and friends open a link to
 * build its preview, which isn't a person clicking. "Cubot" is a phone brand.
 */
const BOT =
  /(?<!cu)bot\b|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-external|^whatsapp|^slack|embedly|headless|lighthouse|monitor|uptime|curl|wget|python|okhttp|go-http|node-fetch|axios|postman/i;

export function isRealClick(req: Request): boolean {
  if (req.method !== 'GET') return false;
  const purpose = req.headers.get('sec-purpose') ?? req.headers.get('purpose') ?? '';
  if (/prefetch|preview/i.test(purpose)) return false;
  const agent = req.headers.get('user-agent');
  return Boolean(agent) && !BOT.test(agent ?? '');
}

export function deviceOf(agent: string): 'phone' | 'tablet' | 'desktop' {
  if (/ipad|tablet|kindle|silk/i.test(agent)) return 'tablet';
  if (/android/i.test(agent) && !/mobile/i.test(agent)) return 'tablet';
  return /mobi|android|iphone|ipod|phone/i.test(agent) ? 'phone' : 'desktop';
}

// Order matters: most browsers also claim to be Chrome or Safari.
const BROWSERS: [RegExp, string][] = [
  [/instagram/i, 'Instagram'],
  [/fban|fbav/i, 'Facebook'],
  [/tiktok|bytedance|musical_ly/i, 'TikTok'],
  [/snapchat/i, 'Snapchat'],
  [/twitter/i, 'X'],
  [/linkedinapp/i, 'LinkedIn'],
  [/edg(e|a|ios)?\//i, 'Edge'],
  [/opr\/|opera|opt\//i, 'Opera'],
  [/samsungbrowser/i, 'Samsung Internet'],
  [/firefox|fxios/i, 'Firefox'],
  [/chrome|crios|chromium/i, 'Chrome'],
  [/safari/i, 'Safari'],
];

export const browserOf = (agent: string) =>
  BROWSERS.find(([pattern]) => pattern.test(agent))?.[1] ?? 'Other';

// iPads and iPhones both say "like Mac OS X", and Android says "Linux".
const SYSTEMS: [RegExp, string][] = [
  [/ipad/i, 'iPad'],
  [/iphone|ipod/i, 'iPhone'],
  [/android/i, 'Android'],
  [/windows/i, 'Windows'],
  [/mac os x|macintosh/i, 'Mac'],
  [/linux|cros/i, 'Linux'],
];

export const osOf = (agent: string) =>
  SYSTEMS.find(([pattern]) => pattern.test(agent))?.[1] ?? 'Other';

/** The site a click came from, such as "instagram.com". Null when unknown. */
export function sourceOf(referer: string | undefined, ownHost: string): string | null {
  if (!referer) return null;
  try {
    // Android apps send android-app://com.example.app, which works here too.
    const host = new URL(referer).hostname.toLowerCase().replace(/^(www|m|l|lm)\./, '');
    return host && host !== ownHost ? host.slice(0, 100) : null;
  } catch {
    return null;
  }
}

/** Today's random salt. Older ones are deleted, which makes old codes untraceable. */
async function dailySalt(env: Bindings): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const find = () =>
    env.DB.prepare('select salt from visitor_salts where day = ?').bind(day).first<string>('salt');
  const existing = await find();
  if (existing) return existing;
  await env.DB.batch([
    env.DB.prepare('delete from visitor_salts where day < ?').bind(day),
    env.DB.prepare('insert or ignore into visitor_salts (day, salt) values (?, ?)').bind(
      day,
      randomToken(),
    ),
  ]);
  return (await find()) ?? '';
}

/** Counts a click and saves its details. Runs after the visitor is redirected. */
export async function recordClick(env: Bindings, req: Request, slug: string): Promise<void> {
  const agent = req.headers.get('user-agent') ?? '';
  const ip = req.headers.get('cf-connecting-ip') ?? '';
  const url = new URL(req.url);
  const cf = req.cf as IncomingRequestCfProperties | undefined;
  const known = (value: unknown) =>
    typeof value === 'string' && value && value !== 'XX' ? value.slice(0, 100) : null;
  const visitor = (await sha256(`${await dailySalt(env)}|${ip}|${agent}`)).slice(0, 16);

  await env.DB.batch([
    env.DB.prepare(
      `update links set clicks = clicks + 1, last_click = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
       where slug = ?`,
    ).bind(slug),
    env.DB.prepare(
      `insert into clicks (slug, at, visitor, country, city, device, os, browser, source, qr)
       values (?, unixepoch(), ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      slug,
      visitor,
      known(cf?.country),
      known(cf?.city),
      deviceOf(agent),
      osOf(agent),
      browserOf(agent),
      sourceOf(req.headers.get('referer') ?? undefined, url.hostname),
      Number(url.searchParams.has('qr')),
    ),
  ]);
}
