export type Role = 'owner' | 'admin';

export interface User {
  email: string;
  role: Role;
}

export interface Bindings {
  DB: D1Database;
  ASSETS: Fetcher;
  LOGIN_LIMIT: RateLimit;
  /** Secrets, set with `wrangler secret put`. */
  OWNER_EMAIL?: string;
  OWNER_PASSWORD?: string;
}

/** Hono env. `user` is set by requireUser on every /api/* request except login and logout. */
export interface AppEnv {
  Bindings: Bindings;
  Variables: { user: User };
}
