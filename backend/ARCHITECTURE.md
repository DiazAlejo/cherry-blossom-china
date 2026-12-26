# Backend architecture

This describes the server as it is. What the product needs from it, including limits it does not meet yet, is in [the requirements](../docs/REQUIREMENTS.md).

## The system

One Cloudflare Worker serves the API and three kinds of Durable Object rooms. D1 holds lasting data.

| Part | Job | Rate |
|---|---|---|
| Worker | Sign-in, tickets, routing a connection to its room | |
| `LobbyRoom`, one per region | Match queue, and which hub a player goes to | |
| `HubRoom` | Up to 15 players in the city | 15 Hz, 10 Hz input |
| `MatchRoom` | 3 against 3 | 60 Hz, 60 inputs a second in 30 messages |

Matches run in the Durable Object alone. The rules live in `server/match-rules.ts` with no Cloudflare imports, so they can move to a Container later. Messages go over WebSockets behind the small interface in `shared/transport.ts`.

## Getting into a room

1. Sign in. A guest may only walk the city and play bots, both inside the browser. An account also gets the hub, the store and matchmaking.
2. Ask for a hub place, or join the match queue and ask again until six are waiting.
3. Receive a ticket: signed, naming one player, room and team, good for 30 seconds and one use.
4. Open the WebSocket with the ticket.

A dropped match player has 20 seconds to ask the queue again and return to the same place.

## Movement

The browser sends intentions (direction, look, stance, jump and lean) numbered in order, never positions. The hub's walls and floors are data in `shared/hub-shape.ts`, read from the hub page by `tools/bake-hub-shape.mjs`; a browser test compares the two. The page walks by the same rules (`shared/hub.ts`) alone and online. In the hub the snapshot's hop is the height of the floor underfoot.

The room applies inputs with `shared/movement.ts`, and only as fast as real time passes. A match message carries two inputs, which the room applies one a step unless more are waiting. The browser runs the same function at once, then replays unanswered input on top of each correction. Others are drawn in the past, between two snapshots: about 67 ms in a match and 133 ms in the hub. A correction under a metre is eased in.

The game page is not built, so it loads this netcode as `game/net-shared.js`, made from `shared/` by `npm run build:game` and committed. `npm run check` fails while it is out of date.

## Fields

Each match field is data in `shared/maps.ts`: its size, pieces and bot opening spots. The server and the game page read the same rows. Matches take the fields in turn; the ticket and the welcome name the room's field, so the page builds it before it connects. The page builds its world once, so choosing another field reloads it.

## Darts

The browser asks for a dart: which blaster, which way, whether sights are up, and the step at which it was drawing the others. It may also ask for a magazine change. The room launches from its own copy of the shooter's eye with the same spread and hook draws as the game page (`shared/darts.ts`), flies each dart, and decides what it meets (`server/combat.ts`). Twenty-five darts per load, spare magazines and reload timing follow the blaster tables. One hit puts a player out. A teammate is never tagged, darts are fired only while the match is live, and a blaster gives no more than one dart per open-bolt cycle.

- A match room keeps one second of where each player was at every step (`server/history.ts`). Targets are judged that many steps back for the dart's whole flight, at most 150 ms (9 steps).
- A view older than the history, after a long freeze, or one from the future is judged on the newest positions.
- A hit on a past position is refused when cover now stands in the way: the dart's path, bent to end on the same part of the target where they are now, must still be clear. The cover is in `shared/cover.ts`.

Not decided here yet: wind, hits on walkers in the hub, and separate bodies for sliding or leaning players. A match walks with the game's pace, jump, slide, kneel, lean, cover, dive and vault. Dive and vault refuse shots, and hit bodies follow hop and the vault pose. The hub has a plain walk, without jumping, sliding or vaulting.

The messages are at protocol version 8. The welcome names the room's field, and a player is announced with name and vest, again after changing vest. Snapshots carry hop, vertical speed, slide, lean, the buttons last applied, and the dive, vault and recovery timers. The game's online mode (`game/online.js`) walks in a match on them; it does not yet send shots or show the server's hits.

Cloudflare bills incoming messages, 20 to a request: six players at 30 a second is 32,400 requests an hour. Local runs hold 60 Hz; Cloudflare timing is unmeasured.

## Safeguards

- **Logs.** Workers Logs keeps every request, without query strings, since those carry tickets. It can still hold players' IP addresses.
- **Sign-in limit.** One address gets 30 sign-ins a minute, guest and account together. Cloudflare counts in each location separately and approximately, and an attacker with many addresses is not stopped.
- **Origins.** A browser page may call the server only from the Worker's own site or one listed in `ALLOWED_ORIGINS`. Requests with no `Origin`, such as from scripts, are let through: sign-in and tickets are what guard those.

## Updating the server

Deploy with `npx wrangler deploy`. A running hub or match room keeps its old code until it goes idle, or for one hour, then restarts and drops its connections. New rooms and the Worker itself run the new code at once, so:

- Keep the calls and stored data between the Worker, lobby and rooms compatible with the previous version for an hour.
- A new protocol version cannot rejoin a room still on the old one.
- For a fix that cannot wait, add `--durable-objects-code-update-mode immediate`. This drops every live match.
- Do not use gradual deployments; nothing here is planned around them.

Cloudflare gives [this delay](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/) on a best-effort basis, and it does not cover its own runtime updates.

## Speedball Legends as the reference

The wish for the match engine is to study [Speedball Legends](https://speedballlegends.com/) and follow it closely. This comes from its public [rules](https://speedballlegends.com/how-to-play/) and [questions](https://speedballlegends.com/faq/) pages. Its licence forbids reverse engineering, so its code and server design are not a source. Its name, art, sounds, fields and code are not copied.

| Speedball Legends | Here | Where it lands |
|---|---|---|
| 3v3 and 5v5 | 3v3, team size is a setting | built |
| Quick play joins the best match by ping; bots hold empty places | First come, first served; bots planned | matchmaking step |
| 7 second countdown, then everyone runs | Countdown of 7 seconds, movement not yet frozen | rounds step |
| One hit and you are out until the next point | Same as the plan: no respawn in a round | built; nothing brings a player back until rounds exist |
| Hold a key 4 seconds at the enemy buzzer to win the point | The game page has it against bots: hold F for 4 seconds to climb to the enemy bell. The server does not judge it yet | combat step |
| Shooting everyone out does not win by itself | Same in the plan | combat step |
| First to 4 points, up to 5 minutes a point | First to 4, 3 minutes a point | rounds step |
| Out players watch and can still talk | Watching teammates; no voice | decided |
| Crouch, prone, sprint, slides, dives, leaning out of cover | Crouch, prone, sprint, jump, slide, kneel, lean, dive, vault | built |
| Practice against bots; sign in with Google or email | Guests play bots; provider not yet chosen | later |

When all six players are out together, nobody scores.

## Not built yet

Rounds and objectives; the hub's shooting range and store on the server; results; bots; ranked, parties and private matches; a real sign-in provider; sending shots and showing the server's hits in the game.

The hub's models and layout are in `../game/hub/` (loaded by `../hub.html`): the spawn temple, the shooting range and the store, with a ring of trees and a ring of city around them that nobody can enter. The page shows the other players of its room (`../game/hub/17b-others.js`), but not whether they are shooting on the range.

## Before any deploy

- The D1 database named in `wrangler.jsonc` has its tables. Apply a later migration with `npx wrangler d1 migrations apply DB --remote`, with a Cloudflare API token in `CLOUDFLARE_API_TOKEN`.
- Check that the account has a `workers.dev` subdomain.
- Set `SIGNING_SECRET` as a Worker secret, at least 32 characters.
- Leave `DEV_SIGN_IN_KEY` unset except for a short private test: whoever holds it can sign in as any name.
- List the game page's site in `ALLOWED_ORIGINS` in `wrangler.jsonc` if the Worker does not serve the page itself.
- Measure on real Cloudflare. Nothing has been measured there.
