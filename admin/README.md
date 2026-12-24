# SEES Links admin UI

React 19, Tailwind 4 and shadcn components, built by Vite. It has three pages:

| File | Served at |
|---|---|
| `login.html` | `/` |
| `index.html` | `/admin/` |
| `404.html` | any short link that doesn't exist or is turned off |

Login and 404 are plain HTML, so they show up before any script loads.

## Run it

Start the real API with `pnpm dev` in the repo root and log in at <http://localhost:8787>. For live reload while you work on the UI, also run `pnpm dev:admin` and open <http://localhost:5173/admin/>. It uses the API on port 8787.

`pnpm db:seed` fills your local database with sample links and clicks.

## Where things go

| Path | What |
|---|---|
| `src/index.css` | Every colour, once for light and once for dark |
| `src/pages/` | Overview, Links, People, Audit log |
| `src/components/` | Pieces those pages share. `ui/` is shadcn. |
| `src/lib/api.ts` | The API client and its types |

## Rules

- Light or dark follows the device. There's no switch. Use the colour names from `index.css` (`bg-muted`, `text-brand`), never a hex value, and check both.
- Oswald for headings, Inter for everything else.
- Phones first: it must work at 320 px wide, with buttons at least 44 px tall.
- People and Audit log are only for the owner. The API enforces this too.
