export const SHORT_HOST = "go.seesunilag.com";
export const shortUrl = (slug: string) => `${SHORT_HOST}/${slug}`;

const LAGOS = { timeZone: "Africa/Lagos" } as const;
const number = new Intl.NumberFormat("en-GB");
const date = new Intl.DateTimeFormat("en-GB", { ...LAGOS, day: "numeric", month: "short", year: "numeric" });
const dayOnly = new Intl.DateTimeFormat("en-GB", { ...LAGOS, day: "numeric", month: "short" });
const longDay = new Intl.DateTimeFormat("en-GB", { ...LAGOS, weekday: "long", day: "numeric", month: "long" });
const time = new Intl.DateTimeFormat("en-GB", { ...LAGOS, hour: "numeric", minute: "2-digit", hour12: true });
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const regions = new Intl.DisplayNames("en", { type: "region" });

export const formatCount = (value: number) => number.format(value);
export const formatDate = (value: string | number) => date.format(new Date(value));
/** For chart days, which are plain YYYY-MM-DD dates. */
export const formatDay = (day: string) => dayOnly.format(new Date(`${day}T12:00:00Z`));
export const formatLongDay = (value: string) => longDay.format(new Date(value));
export const formatTime = (value: string) => time.format(new Date(value)).toLowerCase();
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatCount(count)} ${count === 1 ? one : many}`;

export function timeAgo(iso: string): string {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const size = Math.abs(seconds);
  if (size < 60) return "just now";
  if (size < 3600) return relative.format(Math.round(seconds / 60), "minute");
  if (size < 86_400) return relative.format(Math.round(seconds / 3600), "hour");
  if (size < 30 * 86_400) return relative.format(Math.round(seconds / 86_400), "day");
  return formatDate(iso);
}

/** "2 min", "3 h" or "4 d", from unix seconds. */
export function shortAgo(at: number): string {
  const seconds = Math.max(0, Date.now() / 1000 - at);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h`;
  return `${Math.floor(seconds / 86_400)} d`;
}

/** The Lagos date `daysAgo` days back, as YYYY-MM-DD. */
export const lagosDate = (daysAgo = 0) =>
  new Date(Date.now() + 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);

export const hourName = (hour: number) =>
  `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

/** "NG" to "Nigeria". Cloudflare uses T1 for Tor. */
export function countryName(code: string | null): string {
  if (!code || code === "T1") return "Unknown";
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}

const SOURCES: Record<string, string> = {
  "com.whatsapp": "WhatsApp",
  "web.whatsapp.com": "WhatsApp",
  "instagram.com": "Instagram",
  "facebook.com": "Facebook",
  "t.co": "X",
  "x.com": "X",
  "twitter.com": "X",
  "linkedin.com": "LinkedIn",
  "lnkd.in": "LinkedIn",
  "t.me": "Telegram",
  "web.telegram.org": "Telegram",
  "org.telegram.messenger": "Telegram",
  "tiktok.com": "TikTok",
  "youtube.com": "YouTube",
  "google.com": "Google",
  "com.google.android.gm": "Gmail",
  "mail.google.com": "Gmail",
  "com.google.android.googlequicksearchbox": "Google",
};
export const sourceName = (host: string | null) =>
  host ? (SOURCES[host] ?? host) : "Unknown";

export const deviceName = (device: string | null) =>
  device === "desktop" ? "Computer" : capitalize(device);

export const capitalize = (text: string | null) =>
  text ? text[0].toUpperCase() + text.slice(1) : "Unknown";

/** The destination without "https://", which is on nearly every link. */
export const prettyTarget = (target: string) =>
  target.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
