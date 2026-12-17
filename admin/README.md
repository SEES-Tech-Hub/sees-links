# SEES Links — admin UI

Plain Vite + TypeScript (no framework). Covers the admin UI for A1–A12 and P1–P5, plus the branded 404 page (R3).

- **Links** (`#links`) — newest first, search by slug or target, create (optional custom slug with live preview), inline edit destination, disable (with confirmation) / enable, copy short link, download QR PNG.
- **People** (`#people`) — owner pinned first; the owner can add/remove admins; admins get a read-only list.
- **404** — `public/404.html` at the repo root, self-contained (logo inlined).

Hash routing (`#links` / `#people`) means the Worker needs **no SPA fallback**.

## Run

```sh
cd admin
pnpm install
pnpm dev          # http://localhost:5173 — mock API
```

`pnpm build` runs `tsc --noEmit` and outputs `admin/dist`. `base: './'` keeps asset
URLs relative, so the Worker can serve `admin/dist` under `/admin/` without a
rebuild.

## Mock vs real API

`src/api.ts` is the only switch:

- `pnpm dev` → **mock** (`src/mock.ts`), contract-accurate to `docs/PLAN.md` §3, with 140–300 ms latency.
- `VITE_API=real pnpm dev` → **real** `/api/*`, proxied to `http://localhost:8787` (`wrangler dev`).
- `pnpm build` → **real** API by default. `VITE_API=mock pnpm build` forces the mock
  (useful for static previews). Mock code is tree-shaken out of normal production builds.

The real client expects the contract's envelope shapes (`{ links }`, `{ people }`),
`{ "error": "...", "message": "..." }` on failure, and `204` for `DELETE /api/people/:email`.

### Mock test hooks

- Sidebar pill **"Mock data · view as admin/owner"** toggles the signed-in role so the
  read-only admin People screen (P5) can be previewed. Not rendered against the real API.
- Adding any email that starts with `fail@` throws the 502 `access_sync_failed`
  response to exercise that message.
- Seed links: `dinner` (enabled), `y3-group` (enabled), `kQzWbe` (random-looking,
  enabled), `old-form` (disabled). State is in memory and resets on reload.

## Notes for integration

- `admin/package.json` + `admin/pnpm-lock.yaml` exist because the root scaffold had not
  landed when this was built. Dependencies (`vite`, `typescript`, `qrcode`,
  `@types/qrcode`) can be merged into a root workspace later; scripts should keep
  serving `admin/` as the Vite root with `base: './'`.
- Mock validation mirrors the contract: custom slugs lowercase `[a-z0-9-]{1,64}`,
  reserved slugs (`admin`, `api`, `assets`, `favicon.ico`, `robots.txt`), 6-letter
  mixed-case random slugs via `crypto.getRandomValues`, targets must be `http(s)://`
  and cannot point back at `go.seesunilag.com`.
- `admin/public/` holds copies of the logo: `sees-logo-white.png` (for dark surfaces),
  `sees-logo-green.png` (recolored `#013f31` for light surfaces), and `favicon.png`.
- Tokens (`src/styles/tokens.css`) come from the SEES Tech Hub CSS: green `#013f31`
  primary, `#01221a` nav/dock, mint `#8ff0d6` active/enabled, gold `#ffb703` fill-only
  accent, warm `#faf9f6` background. No external fonts or CSS frameworks.
