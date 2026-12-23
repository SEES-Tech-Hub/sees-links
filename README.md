# sees-links

The SEES link shortener, live at `go.seesunilag.com`. It runs on Cloudflare Workers with a D1 database.

- [docs/PRD.md](docs/PRD.md): what we're building and why
- [docs/PLAN.md](docs/PLAN.md): the API contract and who owns what

## Get it running

You need Node 22.19 or newer and [pnpm](https://pnpm.io/installation). **Use pnpm, not npm.** You don't need a Cloudflare account.

```sh
pnpm install
cp .dev.vars.example .dev.vars
pnpm dev
```

Open <http://localhost:8787> and log in with `owner@example.com` and `password` (they're in `.dev.vars`). The database is a local file under `.wrangler/`, so you can't break anything real. Delete that folder to start fresh.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Builds the admin UI, updates the local database and runs the Worker on port 8787 |
| `pnpm dev:admin` | Runs only the admin UI on port 5173, with mock data and live reload |
| `pnpm test` | Runs the tests. Run `pnpm build` once first. |
| `pnpm check` | Everything CI runs: build, types, lint and tests. Run it before you push. |
| `pnpm run deploy` | Tayo only, and rarely needed: merging to `main` deploys by itself. |

To run the admin UI with live reload against the real API, keep `pnpm dev` running and log in at port 8787, then start `VITE_API=real pnpm dev:admin` in a second terminal. In PowerShell: `$env:VITE_API='real'; pnpm dev:admin`.

## Where things go

| Path | What |
|---|---|
| `src/index.ts` | Routes |
| `src/redirect.ts` | `/<slug>` redirects |
| `src/api/` | The `/api/*` endpoints |
| `src/auth.ts` | Login, logout and the check on `/api/*` |
| `migrations/` | Database changes, numbered. Never edit one that's already live; add a new one. |
| `test/` | Tests. They run in the real Workers runtime with every migration applied. |
| `admin/` | The admin UI, a separate Vite package |
| `public/` | The login and 404 pages |
