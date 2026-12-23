import { ApiError } from "./errors";
import { mockApi } from "./mock";
import type { ApiErrorBody, Link, Me, NewPerson, Person } from "./types";

export interface Api {
  me(): Promise<Me>;
  listLinks(q?: string): Promise<Link[]>;
  createLink(input: { slug?: string; target: string }): Promise<Link>;
  updateLink(
    slug: string,
    patch: { target?: string; disabled?: boolean },
  ): Promise<Link>;
  listPeople(): Promise<Person[]>;
  addPerson(email: string): Promise<NewPerson>;
  removePerson(email: string): Promise<void>;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      0,
      "network_error",
      "Couldn't reach the server. Check your connection and try again.",
    );
  }
  if (res.status === 204) return undefined as T;
  // Logged out, or removed by the owner: back to the login page.
  if (res.status === 401) window.location.assign("/");
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const err = (body ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(
      res.status,
      err.error ?? "request_failed",
      err.message ?? "Something went wrong. Try again.",
    );
  }
  return body as T;
}

const realApi: Api = {
  me: () => request<Me>("/api/me"),

  listLinks: async (q) => {
    const query = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    const data = await request<{ links: Link[] }>(`/api/links${query}`);
    return data.links;
  },

  createLink: (input) =>
    request<Link>("/api/links", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  updateLink: (slug, patch) =>
    request<Link>(`/api/links/${encodeURIComponent(slug)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  listPeople: async () => {
    const data = await request<{ people: Person[] }>("/api/people");
    return data.people;
  },

  addPerson: (email) =>
    request<NewPerson>("/api/people", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  removePerson: (email) =>
    request<void>(`/api/people/${encodeURIComponent(email)}`, {
      method: "DELETE",
    }),
};

/**
 * Mock in development by default. `VITE_API=real pnpm dev` talks to `/api/*`
 * (proxied to `wrangler dev` on :8787). Production builds always use the real
 * API unless `VITE_API=mock` is explicitly set.
 */
export const usingMock = import.meta.env.DEV
  ? import.meta.env.VITE_API !== "real"
  : import.meta.env.VITE_API === "mock";

export const api: Api = usingMock ? mockApi : realApi;
