export type Role = "owner" | "admin";

export interface Me {
  email: string;
  role: Role;
}

export interface Link {
  slug: string;
  url: string;
  target: string;
  clicks: number;
  last_click: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  disabled: boolean;
  /** Clicks per day for the last 14 days, oldest first. Only in the list. */
  recent?: number[];
}

export interface Person {
  email: string;
  role: Role;
  added_by: string | null;
  added_at: string | null;
}

/** Returned once, when someone is added. The password can't be seen again. */
export interface NewPerson extends Person {
  password: string;
}

export interface Tally {
  name: string | null;
  clicks: number;
}

export interface LiveClick {
  id: number;
  slug: string;
  /** Unix seconds. */
  at: number;
  country: string | null;
  city: string | null;
  device: string;
  os: string | null;
  source: string | null;
  qr: boolean;
}

/** What's happening right now. Cheap to ask for, so it refreshes by itself. */
export interface Live {
  minutes: number;
  clicks: number;
  latest: LiveClick[];
}

export interface Analytics {
  days: number;
  totals: { clicks: number; visitors: number; qr: number };
  previous: { clicks: number; visitors: number; qr: number };
  series: { date: string; clicks: number; visitors: number }[];
  /** day: 0 is Sunday. Hours are Lagos time. */
  hours: { day: number; hour: number; clicks: number }[];
  countries: Tally[];
  cities: Tally[];
  devices: Tally[];
  /** Android, iPhone and so on. Older clicks don't have this. */
  systems: Tally[];
  browsers: Tally[];
  sources: Tally[];
  links: { slug: string; clicks: number; visitors: number; target: string; disabled: boolean }[];
  recording_since: number | null;
}

export interface AuditEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  target: string | null;
  details: { from?: string; to?: string; target?: string; country?: string | null } | null;
}

export interface AuditPage {
  entries: AuditEntry[];
  more: boolean;
  actors: string[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new ApiError(0, "network", "Couldn't reach the server. Check your connection and try again.");
  });
  // Logged out, or removed by the owner: back to the login page.
  if (res.status === 401) window.location.assign("/");
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error ?? "unknown",
      data?.message ?? "Something went wrong. Try again.",
    );
  }
  return data as T;
}

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  return search.toString();
};

export interface AuditFilters {
  actor?: string;
  action?: string;
  from?: string;
  to?: string;
}

export const api = {
  me: () => request<Me>("/api/me"),
  links: async () => (await request<{ links: Link[] }>("/api/links")).links,
  createLink: (input: { slug?: string; target: string }) =>
    request<Link>("/api/links", "POST", input),
  updateLink: (slug: string, patch: { target?: string; disabled?: boolean }) =>
    request<Link>(`/api/links/${encodeURIComponent(slug)}`, "PATCH", patch),
  people: async () => (await request<{ people: Person[] }>("/api/people")).people,
  addPerson: (email: string) => request<NewPerson>("/api/people", "POST", { email }),
  removePerson: (email: string) =>
    request<void>(`/api/people/${encodeURIComponent(email)}`, "DELETE"),
  analytics: (days: number, slug?: string) =>
    request<Analytics>(`/api/analytics?${query({ days, slug })}`),
  live: (slug?: string) => request<Live>(`/api/analytics/live?${query({ slug })}`),
  exportUrl: (days: number, slug?: string) => `/api/analytics/export?${query({ days, slug })}`,
  audit: (filters: AuditFilters, before?: number) =>
    request<AuditPage>(`/api/audit?${query({ ...filters, before })}`),
};

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Try again.";
