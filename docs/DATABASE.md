# Database

The server keeps lasting data in Cloudflare D1, a SQLite database. Live state stays in each room's own storage, and settings stay in the browser. The schema is in [backend/migrations/](../backend/migrations/), one file per change. Limits and restore are in [DEPLOYMENT.md](DEPLOYMENT.md#cost-and-limits).

## Where data lives

| Data | Lives in | Why |
|---|---|---|
| Players, sign-in links, items, loadouts, matches, results | D1 | Must last |
| Guest device profiles (the device key stored only as a hash) and link codes | D1 | Profiles last; link codes expire |
| Positions, scores in play and the queue | Each room's storage | Live; gone when the room ends |
| Settings, key bindings and the guest's device key | Browser | Kept per browser |

No table holds an IP address. Server logs are a separate matter; see [the safeguards](../backend/ARCHITECTURE.md#safeguards).

## Tables today

Seven tables, all from [`0001_init.sql`](../backend/migrations/0001_init.sql):

| Table | Holds |
|---|---|
| `players` | Id, name and creation time |
| `identities` | A sign-in provider and its subject, pointing to a player |
| `items` | Item id, kind and name |
| `inventory` | The items a player owns |
| `loadouts` | The item a player wears in each slot |
| `matches` | Id, region, mode and creation time |
| `match_players` | The players in a match, with their team |

## Planned for launch

Nine tables: the seven above, plus `devices` and `link_codes`. Other tables gain columns. Each planned change is owned by the work that builds it.

| Table | Planned change | Owned by |
|---|---|---|
| `players` | A four-digit number, unique with the name in any letter case, so a player is found as `name#1234` | Name, number and devices work |
| `identities` | Keeps the Google subject only, never the email address | Sign-in work |
| `devices` (new) | A guest's device key, stored as a hash, linked to a player | Name, number and devices work |
| `link_codes` (new) | A one-use code, valid for 10 minutes, to add another device to a profile | Name, number and devices work |
| `items` | The eight vests as items | Name, number and devices work |
| `inventory`, `loadouts` | Unchanged in shape; they hold the vests a player owns and wears | Name, number and devices work |
| `matches` | Field, score, end time and how the match ended | Results work |
| `match_players` | Tags, bells and whether the player finished; indexed by player | Results work |

Rules that go with these changes:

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
