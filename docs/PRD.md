# sees-links — Product Requirements

**Product:** go.seesunilag.com, the SEES link shortener
**Owner:** Tayo (STH Technical Lead)
**Team:** Nation, Blossom, Udeme. Roles are in [PLAN.md](PLAN.md).
**Status:** approved for build, December 2026

## 1. Problem

SEES shares a lot of links: Google Forms, WhatsApp group invites, Drive folders, event pages and registration portals. Today those links are:

- **Long and ugly.** They're hard to read out in class, put on a flyer or type from a screenshot.
- **Impossible to update.** Once a link is printed on a poster or pinned in 10 WhatsApp groups, a change (a new form, an expired group invite) means reposting everywhere.
- **Invisible.** Nobody knows whether people actually clicked them.

## 2. Solution

`go.seesunilag.com/<slug>` is a short link that SEES owns and can repoint at any time. For example:

- `go.seesunilag.com/dinner` → the dinner registration form
- `go.seesunilag.com/y3-group` → the Year 3 WhatsApp invite

STH members manage links from a small admin page. Everyone else just clicks.

## 3. Users

| User | What they do | How they get in |
|---|---|---|
| **Visitor** (any SEES student, or anyone at all) | Opens a short link | No login |
| **Link manager** (STH core team, SEES excos) | Creates, edits, disables and tracks links | Email on the allow-list, one-time code login |

## 4. Requirements

All of these ship at launch.

### Redirects

| ID | Requirement |
|---|---|
| R1 | `GET /<slug>` sends a **302** to the link's target. It's a 302, not a 301, so browsers don't cache it and edits take effect immediately. |
| R2 | Slugs are matched case-insensitively. `/Dinner` and `/dinner` are the same link. |
| R3 | An unknown or disabled slug shows a branded SEES 404 page with a 404 status, not a blank error. |
| R4 | `go.seesunilag.com/` with no slug is the **admin login**. It redirects to `/admin`, where Cloudflare Access shows its SEES-branded sign-in page (email, then a one-time code). A signed-in manager goes straight to the admin page. |
| R5 | Every successful redirect adds 1 to the link's click count and records the time. Counting must never slow the redirect down. |

### Managing links (admin, login required)

| ID | Requirement |
|---|---|
| A1 | A link manager can create a link with a **custom slug**, or leave the slug blank to get a **random 6-character** one. |
| A2 | Slugs are lowercase `a–z`, `0–9` and `-`, 1–64 characters. A taken slug is rejected with a clear message. |
| A3 | Reserved slugs can't be created: `admin`, `api`, `assets`, `favicon.ico`, `robots.txt`. |
| A4 | Targets must start with `http://` or `https://`, and can't point back at `go.seesunilag.com` (no loops). |
| A5 | A link manager can **edit a link's target**. The slug never changes. |
| A6 | A link manager can **disable** and **re-enable** a link. Links are never deleted, so a printed QR code can always be revived. |
| A7 | The admin page lists all links, newest first, with: slug, target, clicks, last clicked, created by, and status. |
| A8 | A link manager can **search** links by slug or target. |
| A9 | One tap **copies** the full short URL. |
| A10 | A link manager can **download a QR code** (PNG) for any link. |
| A11 | The admin page shows who is signed in. |
| A12 | The admin page works on a phone, since most links get made from one. |

### Access and security

| ID | Requirement |
|---|---|
| S1 | `/admin` and `/api/*` are behind Cloudflare Access with an email allow-list and one-time PIN login. |
| S2 | The Worker **also** verifies the Access token on every `/api/*` request. A request without a valid token gets a 403, even if the dashboard setting is wrong. |
| S3 | Each link records who created it (the email from the Access token). |
| S4 | No secrets live in the repo, and contributors need no Cloudflare account or token. |

## 5. Non-functional requirements

| | Target |
|---|---|
| **Cost** | ₦0. Everything runs on Cloudflare's free plan. |
| **Redirect speed** | Under 100 ms from Lagos, served from Cloudflare's edge |
| **Uptime** | Nothing to sleep or cold-start; no Render or Supabase in the path |
| **Scale** | Comfortably handles thousands of links and tens of thousands of clicks a day (the free plan allows 100k requests a day) |
| **Dev setup** | A new dev goes from clone to a running app in under 5 minutes, with no Cloudflare account |

## 6. Out of scope

- Anyone outside the allow-list creating links
- Per-click analytics (country, device, referrer)
- Link expiry dates and scheduled links
- Custom domains other than `go.seesunilag.com`
- Bulk import

## 7. Success

- Launched on `go.seesunilag.com`, with the first real links (class WhatsApp groups, the current forms) moved onto it in launch week.
- STH and excos post short links instead of raw form or WhatsApp URLs.
- At least one link gets repointed after being shared, with nobody having to repost it. That's the whole point.

## 8. Open questions (for Tayo)

1. ~~Where does `go.seesunilag.com/` go?~~ Decided 16 Dec: it's the admin login (R4).
2. **Who's on the allow-list at launch?** The allow-list is the set of email addresses Cloudflare Access lets sign in. Should it be the STH core team only, or excos too?
