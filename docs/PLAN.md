# sees-links — Build Plan

What we're building and why is in [PRD.md](PRD.md). This doc covers **how**, **who owns what** and **when**.

**Launch target: Sunday 20 December 2026.**

---

## 1. Team and roles

| Person | GitHub | Role |
|---|---|---|
| **Tayo** | @davistar21 | Build owner: Cloudflare, final review, merge, deploy |
| **Nation** | @NATION-eng | Platform lead: repo, tooling, CI, auth, first reviewer |
| **Blossom** | @daisy4blossom-wq | Backend: database, redirect, links API |
| **Udeme** | @idighekere | Frontend: admin UI, 404 page, mobile |

### Tayo — build owner

**Responsible for:**
- **The SEES Cloudflare account. Only Tayo has access**, and nobody else on the team needs it.
- The final review and merge of every PR. `main` is protected, and CODEOWNERS makes Tayo the required reviewer.
- Every production deploy, run from Tayo's machine.
- Answering the PRD's open question: who's on the allow-list (the emails allowed to sign in).

**Cloudflare tasks (about 20 minutes in total):**
1. Create the D1 database `sees-links` and give Nation its `database_id` for `wrangler.toml`. It isn't a secret.
2. Zero Trust → Access → create an application covering `go.seesunilag.com/admin*` and `go.seesunilag.com/api/*`. Policy: an email allow-list, with one-time PIN login. Give Nation the **AUD tag** and the **team domain** for `wrangler.toml` `[vars]`. Neither is a secret.
3. Zero Trust → Settings → Custom pages → **login page**: set the name to "SEES Links", the SEES logo and the SEES colours. This is the login form people see at `go.seesunilag.com/`.
4. First deploy, then add the Worker custom domain `go.seesunilag.com`.

**Done when:** the site is live on `go.seesunilag.com` and the launch links are seeded.

### Nation — platform lead

**Mission:** make it so that Blossom and Udeme only have to think about their features. They should never have to fight tooling.

**Owns:**
- `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, linting and formatting
- `wrangler.toml`
- `src/index.ts`: the Hono app and route wiring
- `src/auth.ts`: Access JWT verification
- `.github/workflows/ci.yml`
- `README.md`: the dev setup
- `vitest.config.ts` and the test helpers

**Delivers, in order:**
1. **Scaffold PR (first, it unblocks everyone):**
   - pnpm, TypeScript, Hono and Wrangler
   - Vite for `admin/`, served through Workers static assets
   - Vitest with `@cloudflare/vitest-pool-workers`
   - `wrangler.toml` with a placeholder `database_id`, a D1 binding called `DB`, and `[vars]` placeholders for `ACCESS_AUD` and `ACCESS_TEAM_DOMAIN`
   - `pnpm dev` working locally (local D1, no Cloudflare login)
   - empty route stubs for Blossom and an empty `admin/` for Udeme
   - a README taking a new dev from clone to running in under 5 minutes
2. **Auth PR: `src/auth.ts` middleware on `/api/*`.**
   - Reads the `Cf-Access-Jwt-Assertion` header and verifies it against `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`, checking the AUD and the expiry.
   - Puts the signed-in email on the request context for Blossom's handlers.
   - In local dev, uses `DEV_USER_EMAIL` from `.dev.vars` instead. That file is git-ignored, and the bypass must be impossible in production.
   - Also adds `GET /api/me`.
   - Tests: no token → 403, bad AUD → 403, expired → 403, valid → passes the email through.
3. **CI PR:** a GitHub Actions workflow that runs `pnpm install --frozen-lockfile`, typecheck, lint and test on every PR. **No Cloudflare token goes in CI, and CI never deploys.**
4. **A `pnpm run deploy` script for Tayo:** `wrangler d1 migrations apply sees-links --remote && wrangler deploy`.

**Also:**
- **First reviewer on every PR from Blossom and Udeme.** Nation reviews first and Tayo approves after.
- Owns integration day: when the backend and frontend meet, Nation makes them work together.

**Done when:** `pnpm dev` works for everyone, CI is green and required, and `/api/*` rejects any request without a valid Access token.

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
     - `isValidSlug` (lowercase `a–z0–9-`, 1–64 characters, not reserved)
     - `isValidTarget` (`http`/`https` only, never pointing at `go.seesunilag.com`)
     - `randomSlug()` (6 characters from `a–z0–9`)
   - Unit tests for every rule in PRD A2–A4.
2. **Redirect PR:**
   - `GET /:slug` lowercases the slug, looks it up, and sends a 302 to the target.
   - Missing or disabled → serve Udeme's `404.html` with a 404 status.
   - The `clicks` and `last_click` update runs inside `ctx.waitUntil()`, so the redirect never waits on the write.
   - `GET /` → 302 to `/admin`. That makes the home URL the admin login, because Access intercepts `/admin` and shows its sign-in page.
   - Tests: hit, miss, disabled, uppercase slug, click count goes up.
3. **Links API PR:**
   - `GET /api/links?q=`, `POST /api/links` and `PATCH /api/links/:slug`, exactly as in §3.
   - `created_by` comes from the email Nation's middleware provides. It is never taken from the request body.
   - A random slug retries if it collides.
   - Tests for every status code in §3.

**Done when:** every row of the API contract has a passing test, and a link created through the API redirects.

### Udeme — frontend

**Mission:** an STH member on a phone can make a short link and share it in under 30 seconds.

**Owns:**
- `admin/`: `index.html`, `src/*.ts` and styles
- `public/404.html`
- the admin UI's mock API (`admin/src/mock.ts`)

**Delivers, in order:**
1. **The UI on mock data.** This can start before the scaffold lands.
   - A mock in `admin/src/mock.ts` that matches §3 exactly.
   - **List view** with: slug, target (truncated), clicks, last clicked, created by, and an enabled/disabled badge. Newest first.
   - A **search box** that filters by slug or target.
   - A **create form** with an optional slug and a required target. Show each API error from §3 as a readable message (for example, "That slug is taken").
   - A **header** showing the signed-in email from `/api/me`.
2. **Actions PR:**
   - **Edit target** (inline or in a modal).
   - **Disable and enable**, with a confirm step before disabling.
   - **Copy short URL**, with a "Copied" toast.
   - **QR code** download as a PNG, generated in the browser. A small library like `qrcode` is fine.
3. **404 page:** `public/404.html`. SEES-branded, says the link doesn't exist or was turned off, with no link to the admin page.
4. **Switch to the real API:** remove the mock, point at `/api/*` on `pnpm dev`, and fix whatever doesn't match.
5. **Mobile pass:** test everything at 375 px wide with no horizontal scroll and buttons big enough for thumbs.

**Done when:** every PRD A-requirement works against the real local API on a phone-width screen.

---

## 2. Stack

| Part | Choice | Why |
|---|---|---|
| Runtime | **Cloudflare Workers** (TypeScript) | `seesunilag.com` is already on Cloudflare; runs at the edge, never sleeps, free |
| Routing | **Hono** | Small, made for Workers |
| Database | **Cloudflare D1** (SQLite) | Free, built into Workers. No Supabase: we're keeping the org's free project slot. |
| Admin login | **Cloudflare Access** | Email one-time PIN; nobody writes login code |
| Admin UI | **Vite + plain TypeScript**, no framework | It's a handful of screens |
| Tests | **Vitest** + `@cloudflare/vitest-pool-workers` | Runs against a real local D1 |
| Package manager | **pnpm only** | Don't use npm on this project |

### Repo layout

```
sees-links/
├── src/
│   ├── index.ts          # Nation: Hono app, route wiring
│   ├── auth.ts           # Nation: Access JWT middleware
│   ├── redirect.ts       # Blossom
│   ├── api/links.ts      # Blossom
│   └── lib/slug.ts       # Blossom
├── migrations/           # Blossom
├── admin/                # Udeme: Vite app, built into static assets
├── public/404.html       # Udeme
├── test/                 # everyone, next to what they own
├── wrangler.toml         # Nation (Tayo supplies the ids)
├── .github/
│   ├── CODEOWNERS
│   └── workflows/ci.yml  # Nation
└── docs/                 # PRD.md, PLAN.md
```

---

## 3. Contract (backend ↔ frontend)

This is the agreement between Blossom and Udeme. **Changing it needs a PR that both of them approve.**

### Schema

`migrations/0001_links.sql`:

```sql
create table links (
  slug        text primary key,                      -- lowercase, [a-z0-9-], 1–64
  target      text not null,                         -- http(s) only
  created_by  text not null,                         -- email from the Access token
  created_at  text not null default (datetime('now')),
  updated_at  text not null default (datetime('now')),
  disabled    integer not null default 0,
  clicks      integer not null default 0,
  last_click  text
);
```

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

All `/api/*` endpoints require a valid Access token; without one they return `403 {"error":"unauthorized"}`.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/api/me` | none | `200 {"email": "..."}` | none |
| GET | `/api/links?q=` | none | `200 {"links": Link[]}`, newest first; `q` matches slug or target | none |
| POST | `/api/links` | `{"slug"?: string, "target": string}` | `201 Link` | `400 invalid_slug`, `400 reserved_slug`, `400 invalid_target`, `409 slug_taken` |
| PATCH | `/api/links/:slug` | `{"target"?: string, "disabled"?: boolean}` | `200 Link` | `400 invalid_target`, `404 not_found` |

Error bodies always look like `{"error": "<code>", "message": "<human readable>"}`.

### Public routes

| Path | Result |
|---|---|
| `/` | 302 → `/admin`. Access shows the sign-in page there, so the home URL is the admin login. |
| `/<slug>` | 302 → target, and the click is counted |
| unknown or disabled slug | 404 + `public/404.html` |

Reserved slugs: `admin`, `api`, `assets`, `favicon.ico`, `robots.txt`.

---

## 4. How we work

- **Branches:** `<name>/<thing>`, for example `blossom/redirect` or `udeme/qr`. Never commit to `main`; it's protected anyway.
- **PRs:**
  - Keep them small, one deliverable each.
  - The description says what it does and how to test it locally.
  - CI must be green.
  - Nation reviews first, then Tayo approves and merges.
- **Stuck for more than an hour?** Say so in the WhatsApp group. Don't sit on it.
- **Cloudflare:** nobody needs it. If something seems to need the dashboard, ask Tayo.
- **Secrets:** there are none in this project. `.dev.vars` is local-only and git-ignored.

---

## 5. Schedule

| Day | Tayo | Nation | Blossom | Udeme |
|---|---|---|---|---|
| **Wed 16 Dec** | Kickoff message; make sure all invites are accepted | **Scaffold PR merged by tonight** | Migration + `slug.ts` with tests | UI on mock: list + create |
| **Thu 17 Dec** | Review and merge; answer the open questions | Auth middleware + `/api/me` | Redirect + click counting | Search + edit + disable |
| **Fri 18 Dec** | Create the D1 database and the Access app; send the ids | CI required on `main`; deploy script | Links API (GET/POST/PATCH) | Copy + QR + 404 page |
| **Sat 19 Dec** | First deploy to `go.seesunilag.com` | Integration: frontend + backend together | Fix integration bugs | Switch to the real API; mobile pass |
| **Sun 20 Dec** | **Launch.** Seed the first links | Smoke test in production | Smoke test in production | Smoke test on a phone |

**If time runs short, cut in this order:** the QR code, then search. Nothing else gets cut.

---

## 6. Launch checklist

- [ ] A link created in `/admin` in production redirects, and its click count goes up
- [ ] `curl https://go.seesunilag.com/api/links` with no token → 403
- [ ] Unknown slug → branded 404 page
- [ ] `go.seesunilag.com/` → the SEES-branded sign-in page; after login, the admin page
- [ ] The admin page works on a phone
- [ ] CI is green on `main`
- [ ] The README gets a new dev running in under 5 minutes, with no Cloudflare account
- [ ] Launch links seeded (class WhatsApp groups, current forms)
