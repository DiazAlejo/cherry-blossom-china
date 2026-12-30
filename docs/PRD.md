# Product requirements: 3v3 foam-dart shooter

**Platform:** desktop web browser, keyboard and mouse. **Release:** casual online play. **First region:** US East. **Infrastructure:** Cloudflare first.

## 1. Product

A hub-first game, in the way Club Penguin is: you spawn in a social hub with other players, show off and change your soldier, practise on a shooting range, and walk into 3 against 3 matches. The hub is in third person; matches are in first person.

**Audience:** teens and up; casual and competitive players who like shooters such as Apex Legends and Warzone.

**The first release completes one loop:** hub → matchmaking → match → results → the same hub.

## 2. Where it stands

| Area | Today |
|---|---|
| Offline match against bots | Built |
| Hub | Models, layout, store shelves and shooting range built as a walk in third person, with the other players of an online hub, preset quick chat and emotes once you sign in with Google or continue as a guest; the game starts there, under the title screen, the red gate leads to a walkway around the netted playing field, and six green spots beside it open private games with players in the same hub or with bots, and offer the online queue |
| Online server | Google sign-in, guest profiles, hub and match rooms, queue, movement and dart hits, run locally only |
| Online play from the game | The server decides movement, tags, bell rounds and the first-to-four result. The result is saved to player profiles. |
| Deployment | None yet; the plan is in [DEPLOYMENT.md](DEPLOYMENT.md) |

## 3. Scope

### In the first release

- Social hubs of about 10-15 players, filling the fullest hub with room first.
- Preset quick chat, emotes, and changing your soldier and vest.
- Shooting range, and a store that sells for coins.
- Online matchmaking from the spots beside the field, with bots filling empty places.
- One private court per hub, joined from the same six spots. The winning team holds the court and the other side opens to one Next team (built).
- First-person 3v3 rounds won at the bell, with no respawn inside a round and teammate spectating.
- Accounts, owned items, equipped look and match results that last.
- Guests play everything except the store, with a device profile of name, number and saved stats. Signed-in players, through Google sign-in, also get the store. Rules are in [specs/hub.md](specs/hub.md#accounts).

### Not in the first release

- Ranked play and ratings.
- Free text or voice chat.
- Parties and automatic friend placement.
- Watching by people outside the match.
- Touch or controller play.

## 4. Player journey

1. Open the game in a browser. As a guest you can walk, play bots and join the hub, matchmaking and private games, but not use the store; signing in with Google opens the store too.
2. Arrive in a hub with other players.
3. Change your soldier, visit the store or use the range.
4. Walk through the red gate to the field and step on one of the six spots for an online match or a private game.
5. Play until one side has won the match.
6. See the result and return to the same hub.

## 5. Acceptance

The first release is playable when every requirement in [REQUIREMENTS.md](REQUIREMENTS.md) is Built and:

- A full hub of players shares one place without exceeding its limit.
- Equipped items are still there after reconnecting.
- Blasters cannot fire outside the range or a match.
- One player alone can finish an online match, with bots in the empty places.
- Out players can watch teammates and cannot act.
- Several matches run at once without sharing state.
- Results last, and players return to their hub.
- A new player finishes the loop in the [creative brief](BRIEF.md) without help.

## 6. Milestones

1. **Foundation:** two browsers share a server-run room. Partly done: they walk and shoot in a local match.
2. **Hub first:** the game starts in the shared hub, in third person, with the range and the soldier's look.
3. **Matchmaking:** the spots beside the field, bots, private games.
4. **Online match rules:** darts, the bell, rounds and spectating on the server. Built. Online tag replays are still planned.
5. **Full loop:** results last and players can return to their hub. Matchmaking starts from the field spots. Online bot fill lets one person start a match; the store is parked.
6. **Validation:** concurrent matches, disconnects, delay, full hubs, measured on Cloudflare.

## 7. Open questions

Still open. The first two are parked with the store; the third waits on measurement.

1. What does the store sell: cosmetics only, or also the consumables on its shelves? Do any of them change play? The store is parked until its owner reopens it.
2. What do coins cost, what does a match earn, and which payment provider takes real money? Parked with the store.
3. Can Cloudflare meet the delay and placement targets? Nothing is measured there yet; the [private test site](DEPLOYMENT.md#private-test-site) measures it.

### Closed

| Question | Answer | Where it is written |
|---|---|---|
| Match length | First to 4 points, each point up to 3 minutes | [match](specs/match.md) |
| Sign-in provider | Google | [hub](specs/hub.md#accounts), [server](../backend/ARCHITECTURE.md) |
| Soldier colour | The plastic shows the team in a match; soldiers are green only in the hub; the vest is always the player's, except that blue and yellow vests stay out of matches | [look and performance](specs/look-and-performance.md#look) |
| A player who leaves for good | A bot takes the place at the next point; no penalty | [match](specs/match.md#winning-a-point) |
| Two bells rung at once | Nobody scores; the point is replayed | [match](specs/match.md#winning-a-point) |
| Guests and private games | Guests may use everything except the store, private games included; joining from a link waits for the invite link | [hub](specs/hub.md#accounts) |

## 8. Later

Ranked queues, parties, dedicated spectator modes, more maps, team sizes, modes and regions, invite links for private games, and [match referees](specs/match.md#referees). Keep room for them; do not let them delay the first release.
