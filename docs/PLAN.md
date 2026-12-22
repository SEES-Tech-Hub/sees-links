# sees-links — Build Plan

What we're building and why is in [PRD.md](PRD.md). This doc covers **how**, **who owns what** and **when**.

**Launch target: Thursday 24 December 2026.** (Rescheduled on 20 Dec, after Gebrehiwot replaced Nation.)

---

## 1. Team and roles

| Person | GitHub | Role |
|---|---|---|
| **Tayo** | @davistar21 | Build owner: Cloudflare, final review, merge, deploy |
| **Gebrehiwot** | @gebrehiwot | Platform lead: repo, tooling, CI, auth and access management, first reviewer |
| **Blossom** | @daisy4blossom-wq | Backend: database, redirect, links API |
| **Udeme** | @idighekere | Frontend: admin UI (links and People), 404 page, mobile |

### Tayo — build owner

**Responsible for:**
- **The SEES Cloudflare account. Only Tayo has access**, and nobody else on the team needs it.
- The final review and merge of every PR. `main` is protected, and CODEOWNERS makes Tayo the required reviewer.
- Every production deploy, run from Tayo's machine.
- Being the **owner**: the only person who can add or remove people with access (PRD P1–P6). At launch, Tayo is the only person with access.

**Cloudflare tasks (about 30 minutes in total):**
1. Create the D1 database `sees-links` and put its `database_id` in `wrangler.toml`.
2. Zero Trust → Access → create a self-hosted application covering the paths `admin` and `api` on `go.seesunilag.com`, with one-time PIN login. Don't add a `*`: a path already covers everything under it, and `admin*` would also put the login in front of a short link like `/admin-list`. Give it **one Allow policy with your email only**. From then on, the app manages that policy's email list (the People screen), so you never edit it by hand again.
3. Collect these for `wrangler.toml` `[vars]`. None of them is a secret:
   - the **AUD tag**
   - the **team domain** (`<team>.cloudflareaccess.com`)
   - the **account id**
   - the **Access app id**
   - the **policy id**
4. Create a Cloudflare **API token** with exactly one permission: *Account → Access: Apps and Policies → Edit*, on the SEES account only. Then, on your machine:
   - `pnpm wrangler secret put CF_API_TOKEN`, and paste the token
   - `pnpm wrangler secret put OWNER_EMAIL`, and enter your email

   Both stay in Cloudflare. Never commit them or send them to anyone. Your email stays out of this public repo too.
5. Zero Trust → Settings → Custom pages → **login page**: set the name to "SEES Links", the SEES logo and the SEES colours. This is the login form people see at `go.seesunilag.com/`.
6. First deploy, with `pnpm run deploy`. It adds the domain `go.seesunilag.com` itself, from `wrangler.toml`.

**Done when:** the site is live on `go.seesunilag.com` and the launch links are seeded.

### Gebrehiwot — platform lead

**Mission:** make it so that Blossom and Udeme only have to think about their features. They should never have to fight tooling.

**Owns:**
- `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, linting and formatting
- `wrangler.toml`
- `src/index.ts`: the Hono app and route wiring
- `src/auth.ts`: Access JWT verification and the People check
- `src/api/people.ts` and `src/lib/access-sync.ts`: access management
- `migrations/0002_people.sql`
- `.github/workflows/ci.yml`
- `README.md`: the dev setup
- `vitest.config.ts` and the test helpers

**Delivers, in order:**
1. **Scaffold PR (first, it unblocks everyone):**
   - pnpm, TypeScript, Hono and Wrangler
   - Vite for `admin/`, served through Workers static assets
   - Vitest with `@cloudflare/vitest-pool-workers`
   - `wrangler.toml` with a placeholder `database_id`, a D1 binding called `DB`, and `[vars]` placeholders for `ACCESS_AUD`, `ACCESS_TEAM_DOMAIN`, `CF_ACCOUNT_ID`, `ACCESS_APP_ID` and `ACCESS_POLICY_ID`. The secrets `CF_API_TOKEN` and `OWNER_EMAIL` go in `.dev.vars.example` with fake values.
   - `pnpm dev` working locally (local D1, no Cloudflare login)
   - empty route stubs for Blossom and an empty `admin/` for Udeme
   - a README taking a new dev from clone to running in under 5 minutes
2. **Auth PR: `src/auth.ts` middleware on `/api/*`.**
   - Reads the `Cf-Access-Jwt-Assertion` header and verifies it against `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`, checking the AUD and the expiry.
   - Then checks the email: it's either `OWNER_EMAIL` (role `owner`) or a row in `people` (role `admin`). Anyone else gets a 403, even with a valid token. This is what locks a removed person out immediately, because an Access session can outlive the policy change.
   - Puts `{ email, role }` on the request context for Blossom's handlers.
   - In local dev, uses `DEV_USER_EMAIL` from `.dev.vars` instead. That file is git-ignored, and the bypass must be impossible in production.
   - Also adds `GET /api/me`.
   - Tests: no token → 403, bad AUD → 403, expired → 403, valid but not on the People list → 403, owner and admin → pass through with the right role.
3. **People PR (access management, PRD P1–P6):**
   - `migrations/0002_people.sql` (§3).
   - `src/api/people.ts`: `GET`, `POST` and `DELETE /api/people`, exactly as in §3. Only the owner can `POST` or `DELETE`; admins get a 403.
   - `src/lib/access-sync.ts`: `syncAccessPolicy(env)` builds the email list (owner plus everyone in `people`) and writes it to the Access policy through the Cloudflare API (`PUT /accounts/{account}/access/apps/{app}/policies/{policy}`, keeping the policy's other fields). It's called after every add or remove.
   - If the sync fails, the database change is rolled back and the API returns `502 access_sync_failed`, so the People list and Access never disagree.
   - Owner protection: the owner never appears as a row, can't be added and can't be removed.
   - In local dev (no `CF_API_TOKEN`), the sync only logs what it would send.
   - Tests: owner adds, owner removes, an admin tries to add (403), adding a duplicate (409), removing the owner (400), a sync failure rolls back (mock the Cloudflare API).
4. **CI PR:** a GitHub Actions workflow that runs `pnpm install --frozen-lockfile`, typecheck, lint and test on every PR. **No Cloudflare token goes in CI, and CI never deploys.**
5. **A `pnpm run deploy` script for Tayo:** `wrangler d1 migrations apply sees-links --remote && wrangler deploy`.

**Also:**
- **First reviewer on every PR from Blossom and Udeme.** Gebrehiwot reviews first and Tayo approves after.
- Owns integration day: when the backend and frontend meet, Gebrehiwot makes them work together.

**Done when:** `pnpm dev` works for everyone, CI is green and required, `/api/*` rejects anyone who isn't the owner or on the People list, and adding or removing someone updates the Access policy.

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
   - `GET /` → 302 to `/admin`. That makes the home URL the admin login, because Access intercepts `/admin` and shows its sign-in page.
   - Tests:
     - a custom slug hits
     - a mixed-case random slug hits only with exact case
     - `/DINNER` finds `dinner`
     - `kQzWbe` and `kqzwbe` are two different links
     - miss, disabled
     - the click count goes up
3. **Links API PR:**
   - `GET /api/links?q=`, `POST /api/links` and `PATCH /api/links/:slug`, exactly as in §3.
   - `created_by` comes from the email Gebrehiwot's middleware provides. It is never taken from the request body.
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
   - Show `502 access_sync_failed` as "Couldn't update access in Cloudflare. Nothing was changed. Try again."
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
| Admin login | **Cloudflare Access** | Email one-time PIN; nobody writes login code. Its policy is managed by the app through the Cloudflare API. |
| Admin UI | **Vite + plain TypeScript**, no framework | It's a handful of screens |
| Tests | **Vitest** + `@cloudflare/vitest-pool-workers` | Runs against a real local D1 |
| Package manager | **pnpm only** | Don't use npm on this project |

### Repo layout

```
sees-links/
├── src/
│   ├── index.ts          # Gebrehiwot: Hono app, route wiring
│   ├── auth.ts           # Gebrehiwot: Access JWT + People check
│   ├── redirect.ts       # Blossom
│   ├── api/links.ts      # Blossom
│   ├── api/people.ts     # Gebrehiwot
│   └── lib/
│       ├── slug.ts       # Blossom
│       └── access-sync.ts# Gebrehiwot
├── migrations/           # 0001 Blossom, 0002 Gebrehiwot
├── admin/                # Udeme: Vite app, built into static assets
├── public/404.html       # Udeme
├── test/                 # everyone, next to what they own
├── wrangler.toml         # Gebrehiwot (Tayo supplies the ids)
├── .github/
│   ├── CODEOWNERS
│   └── workflows/ci.yml  # Gebrehiwot
└── docs/                 # PRD.md, PLAN.md
```

---

## 3. Contract (backend ↔ frontend)

This is the agreement between the backend (Blossom, Gebrehiwot) and the frontend (Udeme). **Changing it needs a PR that both sides approve.**

### Schema

`migrations/0001_links.sql`:

```sql
create table links (
  slug        text primary key,                      -- custom: [a-z0-9-] 1–64 · random: [A-Za-z]{6} · case-sensitive
  target      text not null,                         -- http(s) only, max 2048 characters
  created_by  text not null,                         -- email from the Access token
  created_at  text not null default (datetime('now')),
  updated_at  text not null default (datetime('now')),
  disabled    integer not null default 0,
  clicks      integer not null default 0,
  last_click  text
);
```

`migrations/0002_people.sql` (the owner is never a row; it comes from `OWNER_EMAIL`):

```sql
create table people (
  email     text primary key collate nocase,        -- max 254 characters
  added_by  text not null,
  added_at  text not null default (datetime('now'))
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

All `/api/*` endpoints require a valid Access token **and** an email that's the owner or on the People list. Otherwise they return `403 {"error":"unauthorized"}`.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/api/me` | none | `200 {"email": "...", "role": "owner" \| "admin"}` | none |
| GET | `/api/links?q=` | none | `200 {"links": Link[]}`, newest first; `q` matches slug or target | none |
| POST | `/api/links` | `{"slug"?: string, "target": string}`. Leave out `slug` for a random 6-letter one. | `201 Link` | `400 invalid_slug`, `400 reserved_slug`, `400 invalid_target`, `409 slug_taken` |
| PATCH | `/api/links/:slug` | `{"target"?: string, "disabled"?: boolean}` | `200 Link` | `400 invalid_target`, `404 not_found` |

### `Person` object (JSON)

```json
{ "email": "someone@example.com", "role": "admin", "added_by": "owner@example.com", "added_at": "2026-12-19T10:00:00Z" }
```

The owner appears with `"role": "owner"` and `added_by`/`added_at` set to `null`.

### Access endpoints

| Method | Path | Body | Who | Success | Errors |
|---|---|---|---|---|---|
| GET | `/api/people` | none | owner, admin | `200 {"people": Person[]}`, owner first | none |
| POST | `/api/people` | `{"email": string}` | owner | `201 Person` | `400 invalid_email`, `403 forbidden`, `409 already_has_access`, `502 access_sync_failed` |
| DELETE | `/api/people/:email` | none | owner | `204` | `400 cannot_remove_owner`, `403 forbidden`, `404 not_found`, `502 access_sync_failed` |

Error bodies always look like `{"error": "<code>", "message": "<human readable>"}`.

### Public routes

| Path | Result |
|---|---|
| `/` | 302 → `/admin`. Access shows the sign-in page there, so the home URL is the admin login. |
| `/<slug>` | Exact match first, then lowercase. 302 → target, and the click is counted. |
| unknown or disabled slug | 404 + `public/404.html` |

Reserved slugs: `admin`, `api`, `assets`, `favicon.ico`, `robots.txt`.

---

## 4. How we work

- **Branches:** `<name>/<thing>`, for example `blossom/redirect` or `udeme/qr`. Never commit to `main`; it's protected anyway.
- **PRs:**
  - Keep them small, one deliverable each.
  - The description says what it does and how to test it locally.
  - CI must be green.
  - Gebrehiwot reviews first, then Tayo approves and merges.
- **Stuck for more than an hour?** Say so in the WhatsApp group. Don't sit on it.
- **Cloudflare:** nobody needs it. If something seems to need the dashboard, ask Tayo.
- **Secrets:** the only two (`CF_API_TOKEN` and `OWNER_EMAIL`) live in Cloudflare and are set by Tayo. Locally, `.dev.vars` holds fake values and is git-ignored.

---

## 5. Schedule

Rescheduled on Sun 20 Dec. **Where we are:**
- **Frontend:** done. Udeme's #9 holds the whole admin UI, People screen, 404 page and sign-out, and is waiting on Tayo's final check.
- **Backend:** not started. Gebrehiwot joined on 20 Dec, and Blossom hasn't pushed yet.

| Day | Tayo | Gebrehiwot | Blossom | Udeme |
|---|---|---|---|---|
| **Sun 20 Dec** | Kickoff with Gebrehiwot; check and merge #9; **Cloudflare tasks 1–5** (D1, Access app, API token, secrets, login page) and send the ids | Accept the invite; read PRD + PLAN; start the scaffold around Udeme's existing `admin/` (pnpm workspace, don't replace it) | Migration + `slug.ts` with tests. It's plain TypeScript, so it doesn't need the scaffold. | Write the `VITE_API=real` checklist: every call the UI makes and the response it expects |
| **Mon 21 Dec** | Review and merge the scaffold | **Scaffold PR merged by tonight**, with the real ids from Tayo in `wrangler.toml` | Rebase onto the scaffold; redirect + click counting | Review Blossom's and Gebrehiwot's PRs from the frontend side |
| **Tue 22 Dec** | Review and merge | Auth middleware + People check + `/api/me`; CI required on `main` | Links API (GET/POST/PATCH) | Switch to the real API as each endpoint lands; fix mismatches |
| **Wed 23 Dec** | Review and merge; **first deploy** to `go.seesunilag.com` and add the custom domain | People API + Access sync; deploy script | Fix integration bugs | Full pass against the real local API on a phone |
| **Thu 24 Dec** | **Launch.** Run the launch checklist; seed the first links; add the first admins from the People screen | Smoke test in production | Smoke test in production | Smoke test on a phone |

**The critical path is Gebrehiwot's scaffold on Monday.** Blossom's routes and the first deploy both depend on it. If it isn't merged by Monday night, tell Tayo that day; don't wait.

**If it slips:** the frontend is finished, so cutting UI features no longer saves time. If Wednesday's deploy doesn't happen, launch moves to **Sun 27 Dec** and nothing gets cut. The People screen and the Access sync stay in either way, because without them nobody but Tayo can get in.

---

## 6. Launch checklist

- [ ] A link created in `/admin` in production redirects, and its click count goes up
- [ ] `curl https://go.seesunilag.com/api/links` with no token → 403
- [ ] A random slug is 6 mixed-case letters and works only with exact case; a custom slug works in any case
- [ ] The owner adds a test email from the People screen → that email can sign in. Removing it → the next request is a 403, and it can't sign in again
- [ ] An admin can't add or remove people
- [ ] The Access policy shows exactly the owner plus the People list
- [ ] Unknown slug → branded 404 page
- [ ] `go.seesunilag.com/` → the SEES-branded sign-in page; after login, the admin page
- [ ] The admin page works on a phone
- [ ] CI is green on `main`
- [ ] The README gets a new dev running in under 5 minutes, with no Cloudflare account
- [ ] Launch links seeded (class WhatsApp groups, current forms)
