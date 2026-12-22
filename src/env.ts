export type Role = 'owner' | 'admin';

export interface Bindings {
  DB: D1Database;
  ASSETS: Fetcher;
  ACCESS_AUD: string;
  ACCESS_TEAM_DOMAIN: string;
  CF_ACCOUNT_ID: string;
  ACCESS_APP_ID: string;
  ACCESS_POLICY_ID: string;
  OWNER_EMAIL: string;
  CF_API_TOKEN?: string;
  DEV_USER_EMAIL?: string;
}

/** Hono env. `user` is set by the auth middleware on every /api/* request. */
export interface AppEnv {
  Bindings: Bindings;
  Variables: { user: { email: string; role: Role } };
}
