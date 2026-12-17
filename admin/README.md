# SEES Links — admin UI

Plain Vite + TypeScript (no framework) for the SEES link shortener admin. Covers PRD
**A1–A12** and **P1–P5**, plus the branded 404 page (**R3**).

## Features

### Links (`#links`)

- Newest first, with search by slug or target.
- Table at **≥1230px**; cards below that. Card click stats and creator start
  collapsed behind the header chevron; open cards stay open across list refreshes.
- Row actions: **Copy**, **QR PNG**, edit destination, and disable/enable.
- On **≤900px**, the action menu opens as a floating bottom sheet.
- Create and edit use a centred modal on desktop and a floating bottom sheet on
  mobile. Dialog cards and sheets sit inset from the screen edges with fully
  rounded corners, a full border and circular close buttons.
- Mobile sheets do not autofocus fields, so the keyboard stays closed when they
  open. Once a field is tapped, the sheet lifts above the keyboard and scrolls.
- Long slugs, short URLs, destinations and emails truncate, with the full value in
  `title`. The created-by column is an avatar button that reveals the email on
  click/tap.

### People (`#people`)

- Owner pinned first.
- The owner can add and remove admins.
- Admins get a read-only list.

### Shell and account

- **Desktop:** collapsible dark rail, 18rem expanded / 5.25rem collapsed, persisted
  in `localStorage`.
- **Mobile:** taller top bar and floating dock with a cut-in notch for the lowered gold
  **+** button.
- The mobile avatar opens the account dropdown: email, role, mock role switch and
  **Sign out**. The desktop rail has **Sign out** under the account row. Both link to
  `/cdn-cgi/access/logout`, Cloudflare Access's logout endpoint.
- On mobile, email and role are hidden until tapped.
- Inputs focus via border colour only. There are no shadows anywhere; borders,
  spacing and colour carry depth.

### Loading, 404 and brand

- **Boot loader:** animated SEES ball mark. Four staggered trace groups orbit a
  pulsing centre ball (same animation as the Games Hub loader); static under
  `prefers-reduced-motion`.
- **Data loading:** Links and People show shimmer skeletons that mirror the
  table/cards or person rows that will replace them, falling back to static blocks
  under `prefers-reduced-motion`.
- **404:** `public/404.html` at the repo root, self-contained with the logo inlined.
- **Brand assets:** `favicon.png` is the white mark on a rounded `#01221a` tile.

## Routing

The UI uses hash routes (`#links`, `#people`), so the Worker can serve
`admin/index.html` for `/admin/` with **no SPA fallback**. Clean paths would need
`/admin/people` plus a Worker fallback, and would sit next to the `/<slug>` redirect
namespace.

## Run

```sh
cd admin
pnpm install
pnpm dev          # http://localhost:5173 — mock API
```

## Build

```sh
pnpm build
```

`pnpm build` runs `tsc --noEmit` and outputs `admin/dist`. `base: './'` keeps asset
URLs relative, so the Worker can serve `admin/dist` under `/admin/` without a rebuild.

## API modes

`src/api.ts` is the only switch:

| Command | API | Notes |
| --- | --- | --- |
| `pnpm dev` | **Mock** (`src/mock.ts`) | Contract-accurate to `docs/PLAN.md` §3, with 140–300 ms latency. |
| `VITE_API=real pnpm dev` | **Real** `/api/*` | Proxied to `http://localhost:8787` (`wrangler dev`). |
| `pnpm build` | **Real** by default | Mock code is tree-shaken out. |
| `VITE_API=mock pnpm build` | **Mock** | Useful for static previews. |

The real client expects the contract's envelope shapes (`{ links }`, `{ people }`),
`{ "error": "...", "message": "..." }` on failure, and `204` for
`DELETE /api/people/:email`.

### Mock test hooks

- The **“Mock data · view as admin/owner”** pill (in the account dropdown on mobile)
  toggles the signed-in role, so the read-only admin People screen (P5) can be
  previewed. It is not rendered against the real API.
- An email starting with `fail@` throws the 502 `access_sync_failed` response, to
  exercise that message.
- Seed links: `dinner` (enabled), `y3-group` (enabled), `kQzWbe` (random-looking,
  enabled), `old-form` (disabled). State is in memory and resets on reload.

## Integration notes

### Package layout

`admin/package.json` and `admin/pnpm-lock.yaml` exist because the root scaffold had
not landed when this was built. Dependencies (`vite`, `typescript`, `qrcode`,
`@types/qrcode`) can be merged into a root workspace later. Scripts should keep
serving `admin/` as the Vite root with `base: './'`.

### Validation

Mock validation mirrors the contract:

- Custom slugs: lowercase `[a-z0-9-]{1,64}`.
- Reserved slugs: `admin`, `api`, `assets`, `favicon.ico`, `robots.txt`.
- Random slugs: 6 mixed-case letters, generated with `crypto.getRandomValues`.
- Targets: `http(s)://` only, and they cannot point back at `go.seesunilag.com`.

### Assets and tokens

- `admin/public/` holds the logo copies: `sees-logo-white.png` for dark surfaces,
  `sees-logo-green.png` (recoloured `#013f31`) for light surfaces, and `favicon.png`
  (white mark on a rounded `#01221a` tile, so it stays visible in light browser tabs).
- Tokens (`src/styles/tokens.css`) come from the SEES Tech Hub CSS:
  - green `#013f31` primary
  - `#01221a` nav/dock
  - mint `#8ff0d6` active/enabled
  - gold `#ffb703` fill-only accent
  - warm `#faf9f6` background

No external fonts or CSS frameworks.
