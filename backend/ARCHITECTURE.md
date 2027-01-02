# Backend architecture

This describes the server as it is. What the product needs from it, including limits it does not meet yet, is in [the requirements](../docs/REQUIREMENTS.md).

## The system

One Cloudflare Worker serves the API and three kinds of Durable Object rooms. D1 holds lasting data.

| Part | Job | Rate |
|---|---|---|
| Worker | Sign-in, tickets, routing a connection to its room | |
| `LobbyRoom`, one per region | Public match queue, private parties, and which hub a player goes to | |
| `HubRoom` | Up to 15 players in the city | 15 Hz, 10 Hz input |
| `MatchRoom` | Up to 3 against 3 | 60 Hz, 60 inputs a second in 30 messages |

Matches run in the Durable Object alone. The rules live in `server/match-rules.ts` with no Cloudflare imports, so they can move to a Container later. Messages go over WebSockets behind the small interface in `shared/transport.ts`.

## Getting into a room

1. Sign in, with Google or as a guest. Guests may do everything except use the store. The rules are in [the hub spec](../docs/specs/hub.md#accounts).
2. Ask for a hub place, or join the match queue and ask again until six are waiting or the oldest active queue entry has waited 20 seconds.
3. Receive a ticket: signed, naming one player, room and team, good for 30 seconds and one use.
4. Open the WebSocket with the ticket.

A dropped match player has 20 seconds to ask the queue again and return to the same place. At the next point, a bot takes any still-disconnected player’s place. New arrivals can reserve unclaimed public bot places; they and returning players whose places are now run by bots receive an active seat only between points.

Private parties use `POST /api/hub/private` to claim a field spot, update ready state or set bot counts, and `DELETE /api/hub/private` to leave. Each hub owns one private court in the lobby; each game runs in a fresh MatchRoom, using normal tickets and explicit human and bot slots with no public backfill. The lobby counts those players toward their hub's capacity while they play and reserves their return places on completion.

The match result gives the lobby the active court slots and the players who finished. The lobby replaces the finished game with a saved hold on the winning side and field, so settlement retries cannot reset a subsequent lineup. Only the opposing pads can accept new challengers. Returning winners receive their saved pad when they join the hub; the lobby verifies that they are in the live HubRoom but does not require them to walk back to the pad. Readiness expires with the live claims and does not survive a lobby restart.

When walkers are in the arena, their HubRoom checks the lobby’s private-match assignment and reads one shared field frame at 5 Hz while a match is assigned. The frame has the field, round, authoritative score, and active soldiers’ poses and vest indices, not player identities, darts or match credentials. It goes only to the hub’s walkers at the arena; no one joins the MatchRoom to see it. The browser interpolates the poses without predicting and clears a stale feed. Public queue matches don’t have a hub field.

## Accounts

- A browser makes a random key of 32 bytes and keeps it. The server stores its SHA-256 beside a player (`server/accounts.ts`), and the key brings that player back on the next visit. Signing out forgets it.
- Any way in answers with a session token, good for 12 hours and held only in the page's memory. The page asks for a new one with its key. A token already given is not cut short by signing out.
- For Google, the page passes on the signed answer from Google's button. `server/google.ts` checks the signature against Google's public keys, that it was made for this game and that it is still good, and hands on only the subject. There is no Google secret to keep.
- A link code is eight letters and digits, stored as a hash, and removed by the same statement that reads it, so it works once.

| Call | Does |
|---|---|
| `GET /api/config` | The Google client ID, or null |
| `POST /api/session`, `/api/guest`, `/api/google`, `/api/link` | The ways in, each with the browser's key |
| `POST /api/sign-out` | Forgets the browser's key |
| `GET`, `PATCH /api/me` | The profile; changes name or vest |
| `GET /api/players?tag=` | Finds a player by name#1234 |
| `POST /api/link-code` | A new link code, for guests |

`npm start` passes `/api` and `/ws` on to the server at `http://127.0.0.1:8787`, or the one named in `GAME_SERVER`, so the page and the server share an address as they will once deployed.

## Movement

The browser sends intentions (direction, look, stance, jump and lean) numbered in order, never positions. The hub's walls and floors are data in `shared/hub-shape.ts`, read from the hub page by `tools/bake-hub-shape.mjs`; a browser test compares the two. The page walks by the same rules (`shared/hub.ts`) alone and online. In the hub the snapshot's hop is the height of the floor underfoot.

Rapier moves the body (`shared/physics.ts`). Its colliders are built from the cover shapes in `shared/cover.ts` and the hub's shape, and its character controller slides a standing capsule along them; `shared/movement.ts` owns speeds, jumps, slides, dives and vaults. A vault asks how tall the piece ahead is, so nothing over 1.1 m is vaulted. In a match two standing players stay 0.6 m apart: the one who moves gives way, and the browser tests against the places in the newest snapshot. The room does not move a tagged player; the page animates them walking off without collision. Players in the hub do not block each other.

The page, the Worker and Node each load Rapier their own way (`vite.config.js`, `server/rapier.ts`, `tools/rapier.ts`) from the same version and hand it to `shared/physics.ts`. A place is rounded to the 32 bits a snapshot carries at every step, so both sides go on from the same number; tests compare the two.

The room applies inputs with `shared/movement.ts`, and only as fast as real time passes. A match message carries two inputs, which the room applies one a step unless more are waiting. The browser runs the same function at once. Where the server's place is the one it predicted there is nothing to do; otherwise it goes back to the server's and replays unanswered input. Others are drawn in the past, between two snapshots: about 67 ms in a match and 133 ms in the hub. When snapshots are late, a match draws a player moving on at their last speed for at most 100 ms, stopped by cover, then holds them, and eases them back when snapshots return. The hub holds at once. A correction under a metre is eased in.

The game page imports this netcode directly: `game/` reads it through `shared/browser.ts`, which Vite bundles into the page. The page and the server run the same code, so there is no generated copy to keep in step.

## Fields

Each match field is data in `shared/maps.ts`: its size, pieces and bot opening spots. The server and the game page read the same rows. New games take fields in turn, except for rematches on a held court. The ticket and the welcome name the room's field, so the page builds it before it connects. The page builds its world once, so choosing another field reloads it.

## Darts

The browser asks for a dart: which blaster, which way, whether sights are up, and the step at which it was drawing the others. It may also ask for a magazine change or another blaster. The room launches from its own copy of the shooter's eye with the same rules for spread and hook as the game page (`shared/darts.ts`, with its numbers in `shared/config.ts`), flies each dart, and decides what it meets (`server/combat.ts`). Twenty-five darts per load, spare magazines and reload timing follow the blaster table in `shared/config.ts`. Each blaster keeps its own darts, so changing never refills one. Over all three a player has `ROUND.darts` for the point: the room counts each dart it launches and refuses any more until the next countdown. A page that takes its place again is a new one with full blasters, so after the phase the room tells it what that place still holds (`blasters`): the blaster in hand, how far its magazine change is, every blaster's darts and magazines, and the darts the point still allows. A change takes 0.5 seconds, with no shot or reload during it, except that a message up to 0.1 seconds early is accepted because held-up messages arrive together. The same allowance covers a reload's end and the bolt, and an early shot never brings the next one forward. One hit puts a player out. A teammate is never tagged, darts are fired only while the match is live, and a blaster gives no more than one dart per open-bolt cycle, which includes the 0.1 seconds the page waits before the bolt closes.

- Spread and hook are drawn from a secret of 32 random bytes made for each match (`shared/rng.ts`). It stays in the room's memory and is never sent, logged or saved, so no browser can work out where a dart will go. A room that restarts makes a new one.
- A lean carries the eye 0.46 m aside and 0.07 m down, as on the page. Where cover is in the way the eye is drawn back toward the body, so no dart starts inside or beyond it. The `fired` message gives the place the dart left from.
- A shot from a blaster that is not in hand fires nothing and starts the change to it, so the room catches up with a player whose change it missed.
- A match room keeps one second of where each player was at every step (`server/history.ts`). Targets are judged that many steps back for the dart's whole flight, at most 150 ms (9 steps).
- A view older than the history, after a long freeze, or one from the future is judged on the newest positions.
- The browser sends its waiting input before a shot, and the room holds a shot, reload or change until the input that came before it is applied, so the dart leaves from where the player stood. The wait, a step or two, does not count against the rewind: the dart is flown from the step the shot arrived. It names the step it was drawing, moved on by no more than 100 ms.
- The browser draws its own dart at once with a spread of its own, since the match's secret stays on the server. That dart stops on cover and passes through players; only a `hit` message puts a player out on the page.
- A dart is judged against the drawn soldier's twelve parts, which are the head, torso, chest, arms, legs and blaster that offline play uses. Their radii, and how a soldier holds the head, arms and blaster in every pose, are data in `shared/soldier-shape.ts`, read from the game page's own soldier by `tools/bake-soldier-shape.mjs` at several leans and aim angles in every pose, and at several moments of a hop, slide, dive, vault and climb. `shared/soldier.ts` chooses the pose from what the player is doing and blends between the readings. How fast they go is how fast they really get anywhere, which the history works out with the page's own `travel` (`shared/movement.ts`), so a player who keeps running at cover is hit standing, as others see them. A dart that stays farther from a player than any part of their pose reaches skips them without building the body.
- On foot, from standing and sprinting to kneeling and crawling, the room walks every soldier: at each step it kept, it eases them into their stance as a page does (`shared/walker.ts`), plants their boots with the page's own gait (`shared/gait.ts`) and works out the trunk and legs with the page's own code (`shared/figure.ts`). The head, arms and blaster are posed from the same eased stance and carry as that chest (`shared/upper-pose.ts`). Each snapshot says the step of every player who stands on the gait's boots, and pages draw the others in it, so the legs seen are the legs judged. A hop, slide, dive, recovery or vault is said without one: the page walks it as it draws it, and the room judges it on the readings. A page that is drawing a late player moving on walks their boots itself too, so what it draws then may not be quite what the room judges. The room walks soldiers between points as well, so no walk stops in the middle of a step.
- Browser tests keep every part within 5 cm of the drawn soldier in a sample of settled poses and moments of moves; at every step of walks forward, back, sideways and diagonally, standing and crouched, with their stops and turns on the spot, and part of the way between each two steps; and everything above the legs of a player whom the field holds up. Elsewhere it is an approximation.
- In grounded stance changes and around a sprint, the upper hit pose follows the same inputs as the page, including the limit on how fast their turns gain speed. History keeps that angular lag and the time the blaster starts to come up or down, so a shot judged between ticks does not use the next tick’s carry too early. A slide keeps the entry fade in the baked reading on its original clock; its upper pose is corrected by how far the actual stance and carry have moved from that unblocked reading. The correction does not move the torso or legs of that reading. The page's special whole-body fades, such as walking into or out of lying down, can still put parts farther off during the change; the server does not play a second copy of the visual fade rig.
- A hit on a past position is refused when cover now stands in the way: the dart's path, bent to end on the same part of the target where they are now, must still be clear. The cover is in `shared/cover.ts`, and whether a line meets it is a Rapier ray.

Not decided here yet: wind, and hits on walkers in the hub. A match walks with the game's pace, jump, slide, kneel, lean, cover, dive and vault. Dive and vault refuse shots. The hub has a plain walk, without jumping, sliding or vaulting.

The messages are at protocol version 19. In a hub a player sends the number of a preset line or an emote (`SIGNALS` in `shared/config.ts`), never text. The room refuses an unknown number, drops one that comes less than 0.8 seconds after that player's last, and sends the rest to everyone there, the sender included. A match room closes a connection that sends one. The welcome names the room's field, and a player is announced with name and vest, again after changing vest. A match room announces orange for a blue or yellow vest, whose helmet above cover would look like a side's plastic. Snapshots carry hop, vertical speed, slide, lean, the buttons last applied, the dive, vault and recovery timers, and climb progress when on a ladder. In a match they also carry the step of each player who stands on the gait's boots: where the boots are, how the trunk moves over them, how far the legs have walked and how many times a boot has come down, which is when a page plays a footstep. A player in a hop, slide, dive, recovery or vault, or on a ladder, has none. Match phase messages carry the point number, clock, score, ringer and clear-field deadline. The game's online mode (`game/online.js`) uses those messages for the match and sends a held climb button with movement input. It sends shots, reloads and blaster changes, shows the server's hits, and plays other players' shots from where they left.

Cloudflare bills incoming messages at 20 to a request; the cost is in [DEPLOYMENT.md](../docs/DEPLOYMENT.md#cost-and-limits). Local runs hold 60 Hz. The tick rate and ping on Cloudflare are not measured yet.

## Rounds and results

`server/match-rules.ts` runs on the room's 60 Hz steps. On a new point the room clears its darts, tags, history and pending movement, restores blaster loads and each player's darts for the point, swaps the teams' ends and puts players at their starts; the page reads the ends from the point number in the match phase. During the seven-second countdown and after a tag, it acknowledges movement input without applying it. Only a standing player within reach of the enemy ladder can climb. A released hold, a stale input stream or a tag cancels a climb. Both ladder positions and the climb's height come from `shared/bell.ts`, and which end is a team's from `shared/ends.ts`.

Bot decisions come from `shared/bots.ts`, the same module as offline bots. The room adapter feeds their controls and shot requests through the human input and combat paths. Only human places go in the database.

The room judges both bells after dart impacts on the same step. It also judges the clear-field clock and the three-minute time limit. The fourth point writes the team scores and each participant's team, tags, bells and completion to D1 as one batch. The match room keeps an immutable result and retry alarm in its own storage. A retry writes the same match and player keys. The lobby releases the match seats when that result is recorded. A returning browser asks for its prior hub; private court players have reserved places there, while public players return if there is capacity.

## Safeguards

- **Logs.** Workers Logs keeps every request, without query strings, since those carry tickets. It can still hold players' IP addresses.
- **Sign-in limit.** One address gets 30 sign-ins a minute, all ways in together, wrong link codes included. The address is used for this count alone and is not saved. Cloudflare counts in each location separately and approximately, and an attacker with many addresses is not stopped.
- **Profile limit.** One player gets 60 name or vest changes, searches and link codes a minute.
- **Origins.** A browser page may call the server only from the Worker's own site or one listed in `ALLOWED_ORIGINS`. Requests with no `Origin`, such as from scripts, are let through: sign-in and tickets are what guard those.

## Deploying

Releases, undo, cost and the launch checklist are in [DEPLOYMENT.md](../docs/DEPLOYMENT.md). Its update rules follow from how rooms run: a room keeps the code it started with until it goes idle, so the server must stay compatible across a release.

## Speedball Legends as the reference

The wish for the match engine is to study [Speedball Legends](https://speedballlegends.com/) and follow it closely. This comes from its public [rules](https://speedballlegends.com/how-to-play/) and [questions](https://speedballlegends.com/faq/) pages. Its licence forbids reverse engineering, so its code and server design are not a source. Its name, art, sounds, fields and code are not copied.

| Speedball Legends | Here | Where it lands |
|---|---|---|
| 3v3 and 5v5 | 3v3, team size is a setting | built |
| Quick play joins the best match by ping; bots hold empty places | First come, first served; bots fill after 20 seconds | matchmaking step |
| 7 second countdown, then everyone runs | Countdown of 7 seconds, movement frozen | built |
| One hit and you are out until the next point | No respawn until the next point | built |
| Hold a key 4 seconds at the enemy buzzer to win the point | Hold F for 4 seconds to climb to the enemy bell | built |
| Shooting everyone out does not win by itself | 20 seconds to ring the bell, then the game rings it | built |
| First to 4 points, up to 5 minutes a point | First to 4, 3 minutes a point | built |
| Out players watch and can still talk | Watching teammates first; no voice | built |
| Crouch, prone, sprint, slides, dives, leaning out of cover | Crouch, prone, sprint, jump, slide, kneel, lean, dive, vault | built |
| Practice against bots; sign in with Google or email | Guests play everything but the store; Google sign-in | built |

When all active players are out together, nobody scores.

## Not built yet

The hub's shooting range and store on the server; online tag replays; ranked, cross-hub parties and private invite links.

The hub's models and layout are in `../game/hub/` (loaded by `../hub.html`): the spawn temple, the shooting range and the store, with a ring of trees and a ring of city around them that nobody can enter. The page shows the other players of its room (`../game/hub/17b-others.js`), but not whether they are shooting on the range.

