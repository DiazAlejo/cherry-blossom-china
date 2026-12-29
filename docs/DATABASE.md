# Database

The server keeps lasting data in Cloudflare D1, a SQLite database. Live state stays in each room's own storage, and settings stay in the browser. The schema is in [backend/migrations/](../backend/migrations/), one file per change. Limits and restore are in [DEPLOYMENT.md](DEPLOYMENT.md#cost-and-limits).

## Where data lives

| Data | Lives in | Why |
|---|---|---|
| Players, sign-ins, items, loadouts, matches, results | D1 | Must last |
| Device keys and link codes, stored only as hashes | D1 | Profiles last; link codes expire |
| Positions, scores in play and the queue | Each room's storage | Live; gone when the room ends |
| Settings, key bindings and the device key | Browser | Kept per browser |

No table holds an IP address. Server logs are a separate matter; see [the safeguards](../backend/ARCHITECTURE.md#safeguards).

## Tables today

Nine tables, from [`0001_init.sql`](../backend/migrations/0001_init.sql), [`0002_accounts.sql`](../backend/migrations/0002_accounts.sql) and [`0003_results.sql`](../backend/migrations/0003_results.sql):

| Table | Holds |
|---|---|
| `players` | Id, name, creation time, and a number up to four digits, unique with the name in any letter case, so a player is found as `name#1234` |
| `identities` | A sign-in provider and its subject, pointing to a player. For Google that is the subject only, never the email address. One per provider and player |
| `devices` | A browser's key, stored as a hash, linked to a player; guests and signed-in players alike |
| `link_codes` | A one-use code, stored as a hash and valid for 10 minutes, to add another device to a guest's profile. One per player |
| `items` | Item id, kind and name: the eight vests |
| `inventory` | The items a player owns. Empty: every vest is free to all |
| `loadouts` | The item a player wears in each slot: the vest |
| `matches` | Id, region, mode, creation time and, once finished, field, both team scores, finish time and end reason |
| `match_players` | Players and teams, indexed by player; tags, manually rung bells and whether each player finished |

A seat reservation or a departure before the last point does not count as a finished match. The profile counts completed matches and wins from the saved rows. The match room keeps the final result durably until it has written the full result and released the match from the lobby.

Rules for this data:

- A guest who signs in keeps the same player.
- If that Google account already has a player, the device switches to that player, and the guest's results are not merged into it.
- Saving a result twice changes nothing.
- Stats are added up from the saved matches, so they never disagree with them.

## Parked with the store

| Table | Holds | Owned by |
|---|---|---|
| `coin_entries` (tenth table) | Coins earned and spent, one row per purchase or award, unique per purchase so a retried payment is never charged twice | Store work, parked |

The store's contents, prices, coins per match and payment provider are open questions in the [PRD](PRD.md#7-open-questions). Launch does not need the store.

## Migrations

- Each change is a new numbered file in `backend/migrations/`. It only adds: tables, columns or indexes. Never edit or renumber a file that has been applied.
- A number is taken when a change merges. If two changes were written for the same next number, the one that merges second takes the next free number.
- Database additions apply before the new server goes up, so the version still running keeps working against them.
- Apply with `npx wrangler d1 migrations apply DB --remote`, as [DEPLOYMENT.md](DEPLOYMENT.md#release-steps) describes.
