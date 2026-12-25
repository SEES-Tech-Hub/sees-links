# sees-links — Product Requirements

**Product:** go.seesunilag.com, the SEES link shortener
**Owner:** Tayo (STH Technical Lead)
**Team:** Tayo, Blossom, Udeme. Roles are in [PLAN.md](PLAN.md).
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

A small set of admins manage links from an admin page. Everyone else just clicks.

## 3. Users

| User | What they do | How they get in |
|---|---|---|
| **Visitor** (any SEES student, or anyone at all) | Opens a short link | No login |
| **Owner** (Tayo) | Everything an admin can do, plus decides who has access | Owner email, password login |
| **Admin** (people the owner adds) | Creates, edits, disables and tracks links | Added on the People screen, password login |

## 4. Requirements

All of these ship at launch.

### Redirects

| ID | Requirement |
|---|---|
| R1 | `GET /<slug>` sends a **302** to the link's target. It's a 302, not a 301, so browsers don't cache it and edits take effect immediately. |
| R2 | Lookup is an **exact match first**. If nothing matches exactly, the lowercased slug is tried. Random slugs are case-sensitive: `/aBcDeF` and `/abcdef` are different links. Custom slugs (always lowercase) still work however they're typed: `/Dinner` finds `dinner`. |
| R3 | An unknown or disabled slug shows a branded SEES 404 page with a 404 status, not a blank error. |
| R4 | `go.seesunilag.com/` with no slug is the **admin login page** (email and password). Someone already logged in goes straight to the admin page. |
| R5 | Every successful redirect adds 1 to the link's click count and records the time. Counting must never slow the redirect down. |

### Managing links (admin, login required)

| ID | Requirement |
|---|---|
| A1 | An admin can type a **custom slug** (for example `dinner`) or leave it blank to get a **random slug**. |
| A2 | **Random slugs** are 6 letters, upper or lower case (`A–Z`, `a–z`), for example `kQzWbe`. There are no digits or other characters, and the generator retries if a slug is taken. |
| A2b | **Custom slugs** are lowercase `a–z`, `0–9` and `-`, 1–64 characters. Uppercase input is lowercased before saving. A taken slug is rejected with a clear message. |
| A3 | Reserved slugs can't be created: `admin`, `api`, `assets`, `favicon.ico`, `robots.txt`. |
| A4 | Targets must start with `http://` or `https://`, and can't point back at `go.seesunilag.com` (no loops). |
| A5 | An admin can **edit a link's target**. The slug never changes. |
| A6 | An admin can **disable** and **re-enable** a link. Links are never deleted, so a printed QR code can always be revived. |
| A7 | The admin page lists all links, newest first, with: slug, target, clicks, last clicked, created by, and status. |
| A8 | An admin can **search** links by slug or target. |
| A9 | One tap **copies** the full short URL. |
| A10 | An admin can **download or share a QR code** (PNG) for any link. |
| A11 | The admin page shows who is signed in. |
| A12 | The admin page works on a phone, since most links get made from one. |

### Analytics

| ID | Requirement |
|---|---|
| N1 | For all links, or for one: clicks, visitors and QR scans over 7, 30, 90 or 365 days, compared with the time before. |
| N2 | Where clicks came from: site or app, country, city, device, phone or computer type, and browser. Also the busiest hours. |
| N3 | Each link's latest five clicks, refreshed every 30 seconds. |
| N4 | Clicks download as CSV. |
| N5 | No IP addresses are stored. A visitor is an anonymous code that changes every day, so someone who comes back another day counts again. |

### Audit log (owner only)

| ID | Requirement |
|---|---|
| L1 | Records logins, failed logins, and every change to links and people. Nobody can edit it. |
| L2 | The owner can filter it by person, action and date. |

### Managing access (owner only)

| ID | Requirement |
|---|---|
| P1 | The admin page has a **People** screen listing everyone with access: email, role (owner or admin), who added them, and when. |
| P2 | The owner can **add** someone by email. The app generates their password and shows it once, for the owner to send them. |
| P3 | The owner can **remove** someone. They're logged out at once and their password stops working. A lost password is fixed by removing and re-adding the person. |
| P4 | The owner can't be removed, and there's always exactly one owner. The owner's email and password are Cloudflare secrets, not stored in the repo. |
| P5 | Only the owner can see the People list. Other admins don't get the screen, and the API refuses them. |
| P6 | At launch the only person with access is the owner (Tayo). |

### Access and security

| ID | Requirement |
|---|---|
| S1 | `/admin` and `/api/*` need a login. Sessions last 7 days, and each IP address gets 10 login tries a minute. |
| S2 | Every request checks that the person still has access. If not, they get a 401. |
| S3 | Each link records who created it (the logged-in email). |
| S4 | No secrets live in the repo, and contributors need no Cloudflare account. Passwords and session cookies are only stored hashed. |

## 5. Non-functional requirements

| | Target |
|---|---|
| **Cost** | ₦0. Everything runs on Cloudflare's free plan. |
| **Redirect speed** | Under 100 ms from Lagos, served from Cloudflare's edge |
| **Uptime** | Nothing to sleep or cold-start; no Render or Supabase in the path |
| **Scale** | Comfortably handles thousands of links and tens of thousands of clicks a day (the free plan allows 100k requests a day) |
| **Dev setup** | A new dev goes from clone to a running app in under 5 minutes, with no Cloudflare account |

## 6. Out of scope

- Anyone without access creating links
- More than two roles (owner and admin)
- Link expiry dates and scheduled links
- Custom domains other than `go.seesunilag.com`
- Bulk import

## 7. Success

- Launched on `go.seesunilag.com`, with the first real links (class WhatsApp groups, the current forms) moved onto it in launch week.
- SEES posts short links instead of raw form or WhatsApp URLs.
- At least one link gets repointed after being shared, with nobody having to repost it. That's the whole point.

## 8. Decisions

- **16 Dec:** `go.seesunilag.com/` is the admin login (R4).
- **16 Dec:** at launch only the owner has access. The owner adds more people from the People screen (P1–P6).
- **16 Dec:** random slugs are 6 mixed-case letters (A2). Custom slugs stay lowercase (A2b).
- **23 Dec:** login is email and password, built into the app. Cloudflare Access was dropped because Zero Trust asked for payment.
- **24 Dec:** analytics and an audit log are in. People is visible to the owner only. The admin UI was redesigned.
- **25 Dec:** light mode only, and Geist is the only font.
