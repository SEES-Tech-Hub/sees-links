import type { Bindings } from '../env';

export const AUDIT_ACTIONS = [
  'login',
  'login_failed',
  'link_created',
  'link_edited',
  'link_disabled',
  'link_enabled',
  'person_added',
  'person_removed',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** A log entry to run in the same batch as the change, so neither happens alone. */
export function audit(
  env: Bindings,
  actor: string,
  action: AuditAction,
  target: string | null = null,
  details: Record<string, unknown> | null = null,
) {
  return env.DB.prepare(
    'insert into audit_log (actor, action, target, details) values (?, ?, ?, ?)',
  ).bind(actor, action, target, details && JSON.stringify(details));
}

/** Like `audit`, but only logs if the statement just before it changed something. */
export function auditIfChanged(
  env: Bindings,
  actor: string,
  action: AuditAction,
  target: string,
  details: Record<string, unknown> | null = null,
) {
  return env.DB.prepare(
    `insert into audit_log (actor, action, target, details)
     select ?, ?, ?, ? where changes() > 0`,
  ).bind(actor, action, target, details && JSON.stringify(details));
}
