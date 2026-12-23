import { Hono } from 'hono';
import type { AppEnv } from '../env';

/** Mounted at /api/links, behind requireUser. `c.get('user')` is the signed-in person. */
export const links = new Hono<AppEnv>();

// TODO(Blossom): GET /, POST / and PATCH /:slug, as in PLAN section 3.
