# Claimcheck

> Somebody has your blue bottle.

Claimcheck is a virtual lost & found board built around one metaphor: a coat-check ticket. Every report is one half of a numbered ticket. Somewhere on the board is the other half. The product helps the two find each other, lets them talk privately, and gets the thing back to its person — without collecting a single phone number or email.

Built for a 90-minute school hackathon (junior track). Plain HTML, CSS, vanilla ES modules, Express and one SQLite file. No build step.

---

## Run it

```bash
npm install
npm start
```

Open **http://localhost:3000**.

- **Node 22+** (developed and tested on Node 24). `better-sqlite3` v13 ships prebuilt binaries for current Node releases; on older Node use a matching `better-sqlite3` version.
- `PORT` overrides the port (default `3000`).
- `DB_PATH` overrides the database location (default `./claimcheck.db`).
- The first run creates the database and seeds **10 reports**, including the demo blue-bottle pair and one already-returned item so the counters are not both zero.
- To start over: stop the server, delete `claimcheck.db` (plus any `-wal` / `-shm` files), and start again.

Run the six matching checks at any time:

```bash
npm test
```

---

## Live demo on GitHub Pages

The static build at **https://rudraezz22.github.io/claimcheck/** runs the full interface against a browser-only store (`public/js/demo.js`). GitHub Pages cannot run Node or SQLite, so that build keeps its data in `localStorage` and is per-browser. The real multi-user app is the Express server described above; `render.yaml` deploys it in one click.

## The 90-second demo (blue bottle)

1. Open **Board**. Read the counters: 9 open tickets, 1 returned.
2. Click **I lost something**. Post “Blue steel water bottle”, Bottles & Lunchboxes, Library, and set the date to **5 hours ago**. Description: dent near the bottom, white sticker on the lid.
3. The success screen issues **LF-00XX** and shows **Possible matches** — the seeded found bottle is already a **STRONG** match, with reasons like “Both are blue and white” and “Found 3 hours after it was lost”.
4. Copy the private manage link. Open the found bottle’s ticket (**LF-0002**). Click **This is mine**.
5. Write a message and answer the poster’s secret detail (*ARYA scratched under the base*). Send.
6. Open the saved thread: it is a private conversation with the poster, and the page warns if you paste contact details.
7. Open the manage link for your new post (nav → **My posts**). The claim appears in the **Claims** inbox with the secret answer. Reply as the poster.
8. Click **Mark as returned**, then confirm with **Yes, it's been returned**. The rubber stamp lands, the ticket collapses, and the board returns with “Nice. One less lost thing in the world.” The item is gone from active listings and the **returned** counter went up.

To try the seeded pair without posting anything, open **LF-0002** and note the STRONG match on **LF-0001**.

---

## Privacy model

- **No contact fields exist.** There is no email, phone or address column in the database and no field for them in any form.
- Each **item** gets a 24-character random `manage_token`; each **claim** gets a 24-character `claimant_token`. Tokens are generated with `crypto.randomBytes`, returned **once** on creation, and never appear in any public response.
- Poster routes require the manage token; claimant routes require the claimant token. Lookups are confirmed with `crypto.timingSafeEqual` before anything is returned.
- Public payloads contain only board fields. They never include `manage_token`, `secret_detail`, `claims` or `messages`. The found item exposes only `has_secret: true/false`, because the claim form needs to know whether to ask the verification question.
- The secret detail is visible only on the manage page. The claimant’s secret answer is visible only in the poster’s claims inbox.
- The browser stores manage and thread links in `localStorage` (`claimcheck_tokens`, `claimcheck_claims`) so “My posts” and “Your post” badges work. They are links, not accounts; clearing browser data loses them.
- All user content is rendered with `textContent` / text nodes (the only `innerHTML` values are the fixed SVG icon strings in `ui.js`).
- Posting is rate limited (30 requests / 15 minutes / IP), forms carry a hidden honeypot field, JSON bodies are capped at 700 KB, and every field is length- and enum-validated on the server.
- A light regex nudge appears under messages that look like they contain an email or phone number. It warns, but never blocks.

---

## Matching

`matching.js` runs offline — no model, no network, no secret data. It compares a report against **active items of the opposite type** and returns up to three matches scoring 40+.

| Signal | Points | How |
| --- | --- | --- |
| Category | 20 / 5 / skip | Same category = 20. Different categories are skipped unless one is “Other” (+5). |
| Text | 45 | Weighted token overlap of name + description. Colours count 2×, capitalised brand-like words 1.5×, synonyms are canonicalised (`bottle` ≈ `flask` ≈ `thermos`), stopwords are dropped and light stemming strips trailing `s`/`es`. A blend of weighted Jaccard and containment is scaled to 45. |
| Location | 20 / 12 | One location containing the other = 20, shared words = 12. |
| Time | 15 | Full points if the found report is 0–24h after the loss (or up to a day before). Decays linearly to zero at 7 days, and is zero if the found report is more than a day *earlier* than the loss. |

Labels: **STRONG** ≥ 75, **LIKELY** ≥ 55, otherwise **POSSIBLE**. Reasons are plain sentences (“Both are blue”, “Same category: Bottles & Lunchboxes”, “Both near the library”, “Found 3 hours after it was lost”). The seeded blue-bottle pair scores as STRONG; the six checks at the bottom of `matching.js` cover that pair, category gating, colour weighting, the time window, location words and the top-three cap.

The optional Claude re-ranking stretch was not built; the app has no AI dependency and no API keys.

---

## Photos

Photos are optional. On upload, the browser draws the image to a canvas at max **800px wide**, encodes JPEG at **0.8**, verifies the result is under **400 KB**, and sends it as a data URL. The server accepts only `data:image/jpeg` or `data:image/png` payloads under 400 KB and stores the string in SQLite. Images live in the database, so free hosts with ephemeral disks do not lose them.

---

## API

Public:

- `GET /api/items?type=&category=&q=` — active items, newest first, public fields only.
- `GET /api/items/:id` — public item + up to 3 `matches`.
- `GET /api/stats` — `{ open, returned }`.
- `POST /api/items` — create; returns `{ id, ticket, manage_token, matches }` once.
- `POST /api/items/:id/claims` — create a claim + first message; returns `{ claimant_token }` once.

Poster (manage token):

- `GET /api/manage/:token` — item incl. secret detail, claims with messages, matches.
- `POST /api/manage/:token/claims/:claimId/messages`
- `PATCH /api/manage/:token/return`
- `DELETE /api/manage/:token` — soft delete.

Claimant (claimant token):

- `GET /api/thread/:claimantToken` — item summary + own messages.
- `POST /api/thread/:claimantToken/messages`

Errors are JSON `{ error, fields? }` with the right status codes. Tickets are shown as `LF-` plus the zero-padded id.

---

## Deploy notes

The app is one Node process and one SQLite file. It needs a **persistent disk** for the database; without one, posts disappear on redeploy.

**Render**

- New **Web Service** from the repo.
- Build command: `npm install`
- Start command: `npm start`
- Node 22 (or newer).
- Add a persistent disk (e.g. mounted at `/var/data`) and set `DB_PATH=/var/data/claimcheck.db`.
- Optional health check: `/api/stats`.

**Railway**

- Deploy from the repo; Railway sets `PORT`.
- Add a volume, mount it (e.g. `/data`), and set `DB_PATH=/data/claimcheck.db`.
- Build `npm install`, start `npm start`.

SQLite means **one instance**: no horizontal scaling, and free instances that sleep still keep the file as long as the disk persists. `better-sqlite3` is a native module, so use a Node version with a matching prebuilt binary (Node 22+). No environment variables beyond `PORT` and `DB_PATH` are required.

---

## Structure

```text
server.js              Express app, validation, routes, security headers
db.js                  SQLite schema, indexes, auto-seed
seed.js                10 demo reports (incl. the blue-bottle pair)
matching.js            Scoring, reasons, six checks (npm test)
public/index.html      Shell, fonts, meta, favicon
public/css/styles.css  Design system, ticket rows, motion, responsive
public/js/app.js       Hash router + cleanup
public/js/api.js       Fetch client with field-level errors
public/js/ui.js        DOM helpers, icons, ticket row, matches, storage, photo resize
public/js/views/       home, post, item, manage, thread, mine
```

Honest limitations: links live in one browser’s localStorage; the manage token is effectively the account, so losing it loses the post; SQLite is single-node; there is no email notification when a match appears (matches are shown when the ticket is posted, opened or managed).
