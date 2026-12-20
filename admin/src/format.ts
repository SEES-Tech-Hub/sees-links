export const SHORT_HOST = "go.seesunilag.com";

/** go.seesunilag.com/dinner — what we show and copy. */
export function shortUrl(slug: string): string {
  return `${SHORT_HOST}/${slug}`;
}

/** https://go.seesunilag.com/dinner — what the QR code encodes. */
export function fullUrl(slug: string): string {
  return `https://${SHORT_HOST}/${slug}`;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const countFmt = new Intl.NumberFormat("en-GB");

export function formatCount(value: number): string {
  return countFmt.format(value);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFmt.format(date);
}

/** "Never" for null, "just now", "2 hours ago", then a date after 30 days. */
export function timeAgo(iso: string | null): string {
  if (!iso) return "Never";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const diff = then - Date.now();
  const abs = Math.abs(diff);
  if (abs < MINUTE) return "just now";
  if (abs < HOUR) return relative.format(Math.round(diff / MINUTE), "minute");
  if (abs < DAY) return relative.format(Math.round(diff / HOUR), "hour");
  if (abs < 30 * DAY) return relative.format(Math.round(diff / DAY), "day");
  return formatDate(iso);
}

export function pluralize(
  count: number,
  one: string,
  many = `${one}s`,
): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}
