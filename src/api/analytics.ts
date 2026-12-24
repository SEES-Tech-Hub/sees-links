import { type Context, Hono } from 'hono';
import type { AppEnv } from '../env';

const DAY = 86_400;
const LAGOS = 3600; // UTC+1 all year
const RANGES = [7, 30, 90, 365];
const LOCAL_DAY = `strftime('%Y-%m-%d', at + ${LAGOS}, 'unixepoch')`;

const now = () => Math.floor(Date.now() / 1000);

/** Unix time when the Lagos day `daysAgo` days back began. */
export const dayStart = (daysAgo: number, time = now()) =>
  Math.floor((time + LAGOS) / DAY) * DAY - LAGOS - daysAgo * DAY;

const dayName = (time: number) => new Date((time + LAGOS) * 1000).toISOString().slice(0, 10);

/** The last `days` days in Lagos, oldest first, as YYYY-MM-DD. */
export const lastDays = (days: number) =>
  Array.from({ length: days }, (_, i) => dayName(dayStart(days - 1 - i)));

function filters(c: Context<AppEnv>) {
  const asked = Number(c.req.query('days'));
  const days = RANGES.includes(asked) ? asked : 30;
  return { days, from: dayStart(days - 1), slug: c.req.query('slug') || null };
}

/** Mounted at /api/analytics, behind requireUser. `?slug=` narrows it to one link. */
export const analytics = new Hono<AppEnv>();

analytics.get('/', async (c) => {
  const { days, from, slug } = filters(c);
  const span = days * DAY;
  const query = (sql: string, start = from, end = now() + 1) =>
    c.env.DB.prepare(
      sql.replace('$where', `at >= ?1 and at < ?2${slug ? ' and slug = ?3' : ''}`),
    ).bind(...(slug ? [start, end, slug] : [start, end]));

  const totals = `select count(*) as clicks, count(distinct visitor) as visitors,
    coalesce(sum(qr), 0) as qr from clicks where $where`;
  const top = (column: string, extra = '') =>
    query(`select ${column} as name, count(*) as clicks from clicks where $where${extra}
      group by ${column} order by clicks desc, name limit 8`);

  const [current, previous, series, hours, countries, cities, devices, systems, browsers, sources, links, first] =
    await c.env.DB.batch<Record<string, unknown>>([
      query(totals),
      // The same stretch of time just before, so today isn't compared with a full day.
      query(totals, from - span, now() + 1 - span),
      query(`select ${LOCAL_DAY} as date, count(*) as clicks, count(distinct visitor) as visitors
        from clicks where $where group by date`),
      query(`select cast(strftime('%w', at + ${LAGOS}, 'unixepoch') as integer) as day,
        cast(strftime('%H', at + ${LAGOS}, 'unixepoch') as integer) as hour, count(*) as clicks
        from clicks where $where group by day, hour`),
      top('country'),
      top('city'),
      top('device'),
      top('os', ' and os is not null'), // null before migration 0004
      top('browser'),
      top('source'),
      query(`select c.slug, count(*) as clicks, count(distinct visitor) as visitors, l.target, l.disabled from clicks c
        join links l on l.slug = c.slug where ${slug ? 'c.slug = ?3 and ' : ''}at >= ?1 and at < ?2
        group by c.slug order by clicks desc, c.slug limit 8`),
      c.env.DB.prepare('select min(at) as at from clicks'),
    ]);

  const byDate = new Map(series.results.map((row) => [row.date, row]));
  return c.json({
    days,
    totals: current.results[0],
    previous: previous.results[0],
    series: lastDays(days).map((date) => ({
      date,
      clicks: byDate.get(date)?.clicks ?? 0,
      visitors: byDate.get(date)?.visitors ?? 0,
    })),
    hours: hours.results,
    countries: countries.results,
    cities: cities.results,
    devices: devices.results,
    systems: systems.results,
    browsers: browsers.results,
    sources: sources.results,
    links: links.results.map((row) => ({ ...row, disabled: Boolean(row.disabled) })),
    /** Unix time of the first detailed click. Earlier clicks are only in each link's total. */
    recording_since: first.results[0]?.at ?? null,
  });
});

const LIVE_MINUTES = 30;

/**
 * What's happening now. The admin asks for this every 30 seconds, so it only
 * reads a few rows through an index. The full numbers above scan far more.
 */
analytics.get('/live', async (c) => {
  const slug = c.req.query('slug') || null;
  const bind = (sql: string, ...values: unknown[]) =>
    c.env.DB.prepare(sql).bind(...values, ...(slug ? [slug] : []));
  const [recent, latest] = await c.env.DB.batch<Record<string, unknown>>([
    bind(
      `select count(*) as clicks from clicks where at >= ?1${slug ? ' and slug = ?2' : ''}`,
      now() - LIVE_MINUTES * 60,
    ),
    bind(
      `select id, slug, at, country, city, device, os, source, qr from clicks
       ${slug ? 'where slug = ?1' : ''} order by at desc limit 5`,
    ),
  ]);
  return c.json({
    minutes: LIVE_MINUTES,
    clicks: recent.results[0]?.clicks ?? 0,
    latest: latest.results.map((row) => ({ ...row, qr: Boolean(row.qr) })),
  });
});

/** Quotes a CSV cell and stops spreadsheets running it as a formula. */
const cell = (value: unknown) => {
  const text = String(value ?? '');
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

const CSV_COLUMNS = ['time', 'slug', 'country', 'city', 'device', 'os', 'browser', 'source', 'qr'];
const CSV_LIMIT = 50_000;

analytics.get('/export', async (c) => {
  const { days, from, slug } = filters(c);
  const { results } = await c.env.DB.prepare(
    `select strftime('%Y-%m-%d %H:%M:%S', at + ${LAGOS}, 'unixepoch') as time, slug, country, city,
       device, os, browser, source, case qr when 1 then 'yes' else 'no' end as qr
     from clicks where at >= ?1${slug ? ' and slug = ?2' : ''} order by at desc limit ${CSV_LIMIT}`,
  )
    .bind(...(slug ? [from, slug] : [from]))
    .all<Record<string, unknown>>();
  const rows = results.map((row) => CSV_COLUMNS.map((column) => cell(row[column])).join(','));
  const name = `sees-links-${(slug ?? 'all').replace(/[^\w-]/g, '')}-${days}-days.csv`;
  return c.body([CSV_COLUMNS.join(','), ...rows].join('\r\n'), 200, {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="${name}"`,
    'cache-control': 'no-store',
  });
});
