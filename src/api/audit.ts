import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { AUDIT_ACTIONS } from '../lib/audit';

interface AuditRow {
  id: number;
  at: string;
  actor: string;
  action: string;
  target: string | null;
  details: string | null;
}

const PAGE = 50;
const DATE = /^\d{4}-\d\d-\d\d$/;

/** Mounted at /api/audit, behind requireUser. Owner only, and read only. */
export const auditLog = new Hono<AppEnv>();

auditLog.get('/', async (c) => {
  if (c.get('user').role !== 'owner') {
    return c.json({ error: 'forbidden', message: 'Only the owner can see the audit log.' }, 403);
  }
  const { actor, action, from, to, before } = c.req.query();
  const where: string[] = [];
  const values: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    where.push(sql);
    values.push(value);
  };
  if (actor) add('actor = ?', actor.trim().toLowerCase());
  if ((AUDIT_ACTIONS as readonly string[]).includes(action ?? '')) add('action = ?', action);
  // Dates are Lagos days; `at` is stored in UTC.
  if (DATE.test(from ?? '')) add("at >= strftime('%Y-%m-%dT%H:%M:%SZ', ?, '-1 hour')", from);
  if (DATE.test(to ?? '')) add("at < strftime('%Y-%m-%dT%H:%M:%SZ', ?, '+23 hours')", to);
  if (Number(before) > 0) add('id < ?', Number(before));

  const [entries, actors] = await c.env.DB.batch<AuditRow>([
    c.env.DB.prepare(
      `select * from audit_log ${where.length ? `where ${where.join(' and ')}` : ''}
       order by id desc limit ${PAGE + 1}`,
    ).bind(...values),
    // Failed logins can hold any email a stranger typed, so they're left out of the filter.
    c.env.DB.prepare(
      "select distinct actor from audit_log where action <> 'login_failed' order by actor",
    ),
  ]);
  return c.json({
    entries: entries.results
      .slice(0, PAGE)
      .map((row) => ({ ...row, details: row.details ? JSON.parse(row.details) : null })),
    more: entries.results.length > PAGE,
    actors: actors.results.map((row) => row.actor),
  });
});
