# Deployment

The game goes public in three stages. Each runs the same code.

| Stage | Where | Who can enter | Status |
|---|---|---|---|
| Local | The developer's computer: `npm run dev` in `backend/` | The developer | Built |
| Private test site | Cloudflare, with its own database | Only the people invited | Planned |
| Public site | Cloudflare, at the address players use | Everyone, once it opens | Planned |

Nothing is deployed yet. The [backend README](../backend/README.md) covers running locally and the checks; `npm run check` must pass before anything moves on.

## Private test site

Planned. A full match of six players and a full hub of 15 run on Cloudflare, with a database of their own, closed to other people. This is where the figures in [cost and limits](#cost-and-limits) are measured.

## Public site

Planned. It opens only once the owner says so, and only after one person can finish an online match with bots. Players reach it at Cloudflare's free `workers.dev` address (decided). Guest profile keys are kept by the browser for one address only, so moving to an address of the owner's own later would lose guest profiles. An own `.com` address costs about $11 a year on a third-party list dated December 25; its availability has not been checked.

Hosting is on Cloudflare's free plan (decided). See [cost and limits](#cost-and-limits) for what that allows.

Payments and opening to the public each need the owner's approval first.

## Release steps

Today, a release is a manual `npx wrangler deploy` from `backend/`. Before deploying, build the test page and package the production assets with `npm run build:page && npm run package:assets`; the package puts only the game pages, `game/`, model files, privacy page, and the local test page under `/tools/` into `backend/public/`. The Worker serves its API and WebSocket routes itself and sends other paths to the static asset binding. Planned: after launch, updates reach players on their own once checks pass on GitHub.

The commands need a Cloudflare API token in `CLOUDFLARE_API_TOKEN`. Each release, in order:

1. Checks pass on GitHub.
2. Database additions apply first, with `npx wrangler d1 migrations apply DB --remote`, so the version still running keeps working.
3. The server and the game go up together from one address. The package includes the two game pages (`index.html` and `hub.html`), `game/`, `models.js`, `models.bin`, and `privacy.html`; the backend test page is kept separately under `/tools/` and is not used by the game.
4. A smoke test: one player signs in, enters the hub and finishes a bot match.

Running rooms keep their old version until they go idle, or for up to one hour, then restart and drop their connections. New rooms and the Worker run the new code at once. So:

- The calls and stored data between the Worker, the lobby and the rooms stay compatible with the previous version for an hour.
- A new protocol version cannot rejoin a room still on the old one.
- For a fix that cannot wait, add `--durable-objects-code-update-mode immediate`. This drops every live match.
- Do not use gradual deployments; nothing here is planned around them.

Cloudflare gives this delay on a best-effort basis, and it does not cover its own runtime updates ([Cloudflare's note](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/)).

## Undo

- **The game and server:** the previous version goes back up.
- **The database:** D1 can restore to any minute in the last 7 days on the free plan, or the last 30 on the paid plan. A restore overwrites the database in place, so anything written after that minute is lost. It is limited to 10 restores per 10 minutes per database ([Cloudflare's note](https://developers.cloudflare.com/d1/reference/time-travel/)).

## Cost and limits

Cloudflare's current free-plan limits, read from its documentation:

| Limit | Free plan |
|---|---|
| Worker requests | 100,000 a day, reset at midnight UTC |
| Durable Object requests | 100,000 a day |
| Durable Object duration | 13,000 GB-seconds a day |
| Row reads and writes (SQLite-backed objects) | 5 million reads and 100,000 writes a day |
| Stored data | 5 GB in total |
| Database restore window (D1) | 7 days |

Each player in a match costs about 5,400 requests an hour: 30 messages a second each, with 20 incoming messages billed as one request. Six players make 32,400 requests an hour. So the free plan allows about 18 hours of match play a day across all players together. Hub time comes on top and is not yet measured.

When the free plan fills up, requests fail until the next daily reset. A busy day can shut everyone out.

For comparison, the paid plan starts at $5 a month and includes 1 million requests a month, then $0.15 per further million. On published prices, 1,000 hours of match play a month would cost about $6 to $18: about $6 if six players share each match, about $18 if everyone plays alone with bots. Hub time is extra. These are calculated, not measured.

Not measured yet: a full hub of 15 on Cloudflare, and the tick rate and ping there. The private test site measures them.

## Launch checklist

Before the public site opens:

- [ ] Publish `privacy.html` at the game's `/privacy.html` address only after reviewing the text, setting a working contact and deletion-request route, and confirming hosting behavior. A file in the release package is not a live page.
- [ ] `SIGNING_SECRET` is set as a Worker secret, at least 32 characters.
- [ ] `DEV_SIGN_IN_KEY` is unset, so the stand-in sign-in is off. `GOOGLE_KEYS_URL`, which only tests set, is unset too.
- [ ] `GOOGLE_CLIENT_ID` in `wrangler.jsonc` is the game's Google client. Its Google project lists the site's address as an authorised JavaScript origin, and its consent screen is published.
- [ ] `ALLOWED_ORIGINS` in `wrangler.jsonc` lists only the site's own address, or the game page's site if the Worker does not serve the page itself.
- [ ] Workers Logs is on. It keeps no query strings, because those carry tickets, but it can still hold IP addresses.
- [ ] Sign-in is limited to 30 a minute from one address ([safeguards](../backend/ARCHITECTURE.md#safeguards)).
- [ ] The account has a `workers.dev` subdomain.
- [ ] The database has its tables: the migrations are applied.
- [ ] Tick rate, ping, a full hub of 15 and a full match of six are measured on Cloudflare.
- [ ] An email alert is set on usage, so a rise toward the daily limits is seen before players are shut out.
- [ ] The owner has approved the opening, and any payment.

The checklist above is a release gate, not evidence that a check has passed. Before a public opening, record exact release revision and results for: package/build and required GitHub checks; backend `npm run check`; D1 migration state and compatibility; verified origin allowlist and published Google consent/origin configuration; secret presence without exposing values (including no `DEV_SIGN_IN_KEY` or `GOOGLE_KEYS_URL`); redacted Workers Logs and configured sign-in limiting; current solo bot match completion around the 20-second fill and separate return-to-same-hub journey; guarded Cloudflare measurements of a 15-player hub and six-player match (tick, ping, stalls and usage); and a usage alert. Historic private readings, source configuration, and fixture tests are not current live release evidence. Do not perform protected live checks or deploy without the separate approval required for them.
