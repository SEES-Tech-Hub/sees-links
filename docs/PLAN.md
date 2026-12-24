# sees-links — Build Plan

What we're building and why is in [PRD.md](PRD.md). This doc covers **how**, **who owns what** and **when**.

**Launch target: Thursday 24 December 2026**, with Sunday 27 December as the fallback.

---

## 1. Team and roles

| Person | GitHub | Role |
|---|---|---|
| **Tayo** | @davistar21 | Everything not listed below: setup, login, People, Cloudflare, review, merge, deploy |
| **Blossom** | @daisy4blossom-wq | Backend: database, redirect, links API |
| **Udeme** | @idighekere | Frontend: admin UI (links and People), 404 page, mobile |

### Tayo — build owner

**Responsible for:**
- **The SEES Cloudflare account. Only Tayo has access**, and nobody else on the team needs it.
- The project setup, CI, login and the People API.
- Reviewing and merging every PR. Merging deploys it.
- Being the **owner**: the only person who can add or remove people (PRD P1–P6). At launch, Tayo is the only person with access.

**Deploys:** every merge to `main` goes live by itself once the checks pass (`.github/workflows/ci.yml`). It updates the database, then deploys. The Cloudflare token is a secret in the `production` environment on GitHub, which only `main` can use.

**Login:** Tayo sets `OWNER_EMAIL` and `OWNER_PASSWORD` in Cloudflare, under the `sees-links` Worker's Settings → Variables and Secrets.

**Done when:** the site is live on `go.seesunilag.com` and the launch links are seeded.

### Blossom — backend

**Mission:** every short link resolves fast and correctly, and the API does exactly what the contract in §3 says.

**Owns:**
- `migrations/`
- `src/redirect.ts`
- `src/api/links.ts`
- `src/lib/slug.ts` (validation and the random slug generator)
- the tests for all of these

**Delivers, in order:**
1. **Migration and validation PR:**
   - `migrations/0001_links.sql` (§3)
   - `src/lib/slug.ts`:
     - `normalizeCustomSlug`: lowercases the input, then checks it is `a–z0–9-`, 1–64 characters and not reserved
     - `isValidTarget`: `http`/`https` only, never pointing at `go.seesunilag.com`
     - `randomSlug()`: 6 letters from `A–Z` and `a–z`, using `crypto.getRandomValues`, not `Math.random`
   - Unit tests for every rule in PRD A2–A4. Include a test that random slugs only ever contain letters.
2. **Redirect PR:**
   - `GET /:slug` looks up the slug **exactly as typed** first. If nothing matches, it tries the lowercased slug. Then it sends a 302 to the target. (Random slugs are case-sensitive; custom ones work in any case. See PRD R2.)
   - Missing or disabled → serve Udeme's `404.html` with a 404 status.
   - The `clicks` and `last_click` update runs inside `ctx.waitUntil()`, so the redirect never waits on the write.
   - Tests:
     - a custom slug hits
     - a mixed-case random slug hits only with exact case
     - `/DINNER` finds `dinner`
     - `kQzWbe` and `kqzwbe` are two different links
     - miss, disabled
     - the click count goes up
3. **Links API PR:**
   - `GET /api/links?q=`, `POST /api/links` and `PATCH /api/links/:slug`, exactly as in §3.
   - `created_by` is `c.get('user').email`, set by `requireUser`. It is never taken from the request body.
   - No slug in the body → `randomSlug()`, retried until it's neither taken nor reserved (`assets` is 6 letters).
   - A custom slug goes through `normalizeCustomSlug` first.
   - Tests for every status code in §3.

**Done when:** every row of the API contract has a passing test, and a link created through the API redirects.

### Udeme — frontend

**Mission:** an admin on a phone can make a short link and share it in under 30 seconds.

**Owns:**
- `admin/`: `index.html`, `src/*.ts` and styles
- `public/404.html`
- the admin UI's mock API (`admin/src/mock.ts`)

**Delivers, in order:**
1. **The UI on mock data.** This can start before the scaffold lands.
   - A mock in `admin/src/mock.ts` that matches §3 exactly.
   - **List view** with: slug, target (truncated), clicks, last clicked, created by, and an enabled/disabled badge. Newest first.
   - A **search box** that filters by slug or target.
   - Long Links and People lists render 50 rows at a time with a **Load more** button (client-side); a new search or reload starts again at the first page.
   - A **create form** with an optional slug and a required target. Show each API error from §3 as a readable message (for example, "That slug is taken").
   - A **header** showing the signed-in email and role from `/api/me`.
   - Make it obvious the slug field is optional: placeholder "leave blank for a random one". Show a live preview of `go.seesunilag.com/<slug>`.
2. **Actions PR:**
   - **Edit target** (inline or in a modal).
   - **Disable and enable**, with a confirm step before disabling.
   - **Copy short URL**, with a "Copied" toast.
   - **QR code** download as a PNG, generated in the browser. A small library like `qrcode` is fine.
3. **People screen (PRD P1–P6):**
   - It lists everyone with access: email, role, added by, added on. The owner is pinned at the top.
   - The owner sees an **Add person** field (email) and a **Remove** button on each admin, with a confirm step. Admins see the list read-only.
   - After adding someone, show their password once, with a button to copy their login details.
4. **404 page:** `public/404.html`. SEES-branded, says the link doesn't exist or was turned off, with no link to the admin page.
5. **Switch to the real API:** remove the mock, point at `/api/*` on `pnpm dev`, and fix whatever doesn't match.
6. **Mobile pass:** test everything at 375 px wide with no horizontal scroll and buttons big enough for thumbs.

**Done when:** every PRD A- and P-requirement works against the real local API on a phone-width screen.

---

## 2. Stack

| Part | Choice | Why |
|---|---|---|
| Runtime | **Cloudflare Workers** (TypeScript) | `seesunilag.com` is already on Cloudflare; runs at the edge, never sleeps, free |
| Routing | **Hono** | Small, made for Workers |
| Database | **Cloudflare D1** (SQLite) | Free, built into Workers. No Supabase: we're keeping the org's free project slot. |
| Admin login | **Email and password**, built in | No outside service. Admin passwords are generated by the app, so they're too long to guess. |
| Admin UI | **React + Tailwind + shadcn**, built by Vite | Charts, dialogs and motion without writing them by hand |
| Tests | **Vitest** + `@cloudflare/vitest-plugin` | Runs against a real local D1 |
| Package manager | **pnpm only** | Don't use npm on this project |

### Repo layout

```
sees-links/
├── src/
│   ├── index.ts          # Tayo: Hono app, route wiring
│   ├── auth.ts           # Tayo: login, sessions
│   ├── redirect.ts       # Blossom
│   ├── api/links.ts      # Blossom
│   ├── api/people.ts     # Tayo
│   └── lib/
│       ├── slug.ts       # Blossom
│       ├── people.ts     # Tayo: who has access, password check
│       └── crypto.ts     # Tayo
├── migrations/           # 0001 Blossom, the rest Tayo
├── admin/                # Vite app: admin UI, login page and 404 page
├── test/                 # everyone, next to what they own
├── wrangler.toml         # Tayo
├── .github/
│   ├── CODEOWNERS
│   └── workflows/ci.yml  # Tayo
└── docs/                 # PRD.md, PLAN.md
```

---

## 3. Contract (backend ↔ frontend)

This is the agreement between the backend (Blossom, Tayo) and the frontend (Udeme). **Changing it needs a PR that both sides approve.**

### Schema

`migrations/0001_links.sql`:

```sql
create table links (
  slug        text primary key,                      -- custom: [a-z0-9-] 1–64 · random: [A-Za-z]{6} · case-sensitive
  target      text not null,                         -- http(s) only, max 2048 characters
  created_by  text not null,                         -- email of the logged-in user
  created_at  text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at  text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  disabled    integer not null default 0,
  clicks      integer not null default 0,
  last_click  text
);
```

`migrations/0002_people_and_sessions.sql` (the owner is never a row; they come from `OWNER_EMAIL` and `OWNER_PASSWORD`):

```sql
-- Everyone who can log in, except the owner (OWNER_EMAIL and OWNER_PASSWORD).
create table people (
  email          text primary key collate nocase,  -- max 254 characters
  password_hash  text not null,
  added_by       text not null,
  added_at       text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

create table sessions (
  token_hash  text primary key,  -- hash of the cookie, never the cookie itself
  email       text not null collate nocase,
  expires_at  integer not null   -- unix seconds
);
create index sessions_email on sessions (email);
```

`0003_clicks_and_audit_log.sql` adds `clicks` (one row per real click), `visitor_salts` and `audit_log`. `0004_click_os.sql` adds `clicks.os`.

### `Link` object (JSON)

```json
{
  "slug": "dinner",
  "url": "https://go.seesunilag.com/dinner",
  "target": "https://forms.gle/abc123",
  "clicks": 42,
  "last_click": "2026-12-20T14:03:11Z",
  "created_by": "someone@example.com",
  "created_at": "2026-12-19T10:00:00Z",
  "updated_at": "2026-12-19T10:00:00Z",
  "disabled": false
}
```

### Endpoints

All `/api/*` endpoints except login and logout need a logged-in user who still has access. Otherwise they return `401 {"error":"unauthorized"}`.

| Method | Path | Does |
|---|---|---|
| POST | `/api/login` | The login form (`email`, `password`). Redirects to `/admin/`, or to `/?error=wrong` or `/?error=slow_down`. |
| GET | `/api/logout` | Ends the session and redirects to `/` |

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/api/me` | none | `200 {"email": "...", "role": "owner" \| "admin"}` | none |
| GET | `/api/links?q=` | none | `200 {"links": Link[]}`, newest first; `q` matches slug or target | none |
| POST | `/api/links` | `{"slug"?: string, "target": string}`. Leave out `slug` for a random 6-letter one. | `201 Link` | `400 invalid_slug`, `400 reserved_slug`, `400 invalid_target`, `409 slug_taken` |
| PATCH | `/api/links/:slug` | `{"target"?: string, "disabled"?: boolean}` | `200 Link` | `400 invalid_target`, `400 invalid_request`, `404 not_found` |

### `Person` object (JSON)

```json
{ "email": "someone@example.com", "role": "admin", "added_by": "owner@example.com", "added_at": "2026-12-19T10:00:00Z" }
```

The owner appears with `"role": "owner"` and `added_by`/`added_at` set to `null`.

### Access endpoints

| Method | Path | Body | Who | Success | Errors |
|---|---|---|---|---|---|
| GET | `/api/people` | none | owner | `200 {"people": Person[]}`, owner first | `403 forbidden` |
| POST | `/api/people` | `{"email": string}` | owner | `201 Person` plus `"password"`, shown only this once | `400 invalid_email`, `403 forbidden`, `409 already_has_access` |
| DELETE | `/api/people/:email` | none | owner | `204` | `400 cannot_remove_owner`, `403 forbidden`, `404 not_found` |

### Analytics and audit endpoints

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | `/api/analytics?days=&slug=` | owner, admin | Totals, clicks per day, and breakdowns. `days` is 7, 30, 90 or 365. The types are in `admin/src/lib/api.ts`. |
| GET | `/api/analytics/live?slug=` | owner, admin | Clicks in the last 30 minutes and the latest five |
| GET | `/api/analytics/export?days=&slug=` | owner, admin | CSV download |
| GET | `/api/audit?actor=&action=&from=&to=&before=` | owner | 50 entries at a time, newest first |

Error bodies always look like `{"error": "<code>", "message": "<human readable>"}`.

### Public routes

| Path | Result |
|---|---|
| `/` | The login page, or 302 → `/admin/` if already logged in |
| `/<slug>` | Exact match first, then lowercase. 302 → target, and the click is counted. |
| unknown or disabled slug | 404 + the not-found page (`admin/404.html`) |

Reserved slugs: `admin`, `api`, `assets`, `favicon.ico`, `robots.txt`.

---

## 4. How we work

- **Branches:** `<name>/<thing>`, for example `blossom/redirect` or `udeme/qr`. Never commit to `main`; it's protected anyway.
- **PRs:**
  - Keep them small, one deliverable each.
  - The description says what it does and how to test it locally.
  - CI must be green.
  - Tayo reviews and merges.
- **Stuck for more than an hour?** Say so in the WhatsApp group. Don't sit on it.
- **Cloudflare:** nobody needs it. If something seems to need the dashboard, ask Tayo.
- **Secrets:** `OWNER_EMAIL` and `OWNER_PASSWORD` live in Cloudflare, and the deploy token lives in GitHub Actions. Tayo sets all of them. Locally, `.dev.vars` holds fake values and is git-ignored.

---

## 5. What's left

| Who | What |
|---|---|
| **Blossom, Udeme** | Try the live site on a phone after the first deploy and report anything odd |
| **Tayo** | First deploy, launch checklist, seed the first links |

---

## 6. Launch checklist

- [ ] A link created in `/admin` in production redirects, and its click count goes up
- [ ] `curl https://go.seesunilag.com/api/links` without logging in → 401
- [ ] A random slug is 6 mixed-case letters and works only with exact case; a custom slug works in any case
- [ ] The owner adds a test email from the People screen → it can log in with the password shown. Removing it → it's logged out at once and can't log in again
- [ ] Another admin can't see People or the audit log
- [ ] Unknown slug → branded 404 page
- [ ] `go.seesunilag.com/` → the login page; after login, the admin page
- [ ] The admin page works on a phone
- [ ] CI is green on `main`
- [ ] The README gets a new dev running in under 5 minutes, with no Cloudflare account
- [ ] Launch links seeded (class WhatsApp groups, current forms)
