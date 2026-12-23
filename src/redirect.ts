import { Hono } from 'hono';
import type { AppEnv } from './env';
import { notFoundPage } from './lib/not-found';

export const redirect = new Hono<AppEnv>();

// TODO(Blossom): look up the slug, 302 to its target and count the click (PRD R1-R5).
redirect.get('/:slug', (c) => notFoundPage(c.env, c.req.url));
