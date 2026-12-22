import { createMiddleware } from 'hono/factory';
import type { AppEnv } from './env';

/**
 * Guards /api/*. Until Access token verification lands (PLAN section 1, Auth PR)
 * this refuses everyone, so the API can't be deployed open by accident.
 */
export const requireUser = createMiddleware<AppEnv>(async (c) =>
  c.json({ error: 'unauthorized', message: 'Sign in to continue.' }, 403),
);
