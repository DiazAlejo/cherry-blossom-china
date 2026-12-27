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
| Hub | Models, layout, store shelves and shooting range built as a walk in first person, with other players when joined through a local server; the game starts there, under the title screen, walking through the arena's open entrance starts a match against bots, and six spots beside it start private ones from 1v1 to 3v3 |
| Online server | Sign-in stand-in, hub and match rooms, queue, movement and dart hits, run locally only |
| Online play from the game | Two or more windows walk in one match; no shots or rounds yet |
| Deployment | None |

## 3. Scope

### In the first release

- Social hubs of about 10-15 players, filling the fullest hub with room first.
- Preset quick chat, emotes, and changing your soldier and vest.
- Shooting range, and a store that sells for coins.
- Online matchmaking through the arena entrance, with bots filling empty places.
- One private game room per hub, joined from six spots beside the arena entrance.
- First-person 3v3 rounds won at the bell, with no respawn inside a round and teammate spectating.
- Accounts, owned items, equipped look and match results that last.
- Guests play the base game; signed-in players get everything.

### Not in the first release

- Ranked play and ratings.
- Free text or voice chat.
- Parties and automatic friend placement.
- Watching by people outside the match.
- Touch or controller play.

## 4. Player journey

1. Open the game in a browser. As a guest you can walk and play bots; signing in opens the hub, store and matchmaking.
2. Arrive in a hub with other players.
3. Change your soldier, visit the store or use the range.
4. Walk through the arena entrance for an online match, or step on one of the six spots for a private game.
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

## 6. Milestones

1. **Foundation:** two browsers share a server-run room. Partly done: they walk together in a local match.
2. **Hub first:** the game starts in the shared hub, in third person, with the range and the soldier's look.
3. **Matchmaking:** arena entrance, bots, private spots.
4. **Online match rules:** darts, the bell, rounds and spectating on the server.
5. **Full loop:** results and items last; players return to their hub; the store sells.
6. **Validation:** concurrent matches, disconnects, delay, full hubs, measured on Cloudflare.

## 7. Open questions

1. Match length: the game plays first to 4 points of up to 3 minutes, which can run past 20 minutes. Is that right, or should it be first to 3 to stay within 5-15 minutes?
2. What does the store sell: cosmetics only, or also the consumables on its shelves? Do any of them change play?
3. What do coins cost, what does a match earn, and which payment provider takes real money?
4. Which sign-in provider?
5. Should a soldier be green for everyone with the team shown by the vest? Today the plastic is yellow or blue by team and the vest is the player's choice.
6. What happens when a player leaves for good in mid-match: a bot, or a short-handed team? Is there any penalty?
7. Do both bells rung at the same moment give the point to the first the server hears, or to nobody?
8. Can a guest join a private game from a shared link, given that guests get only the base game?
9. Can Cloudflare meet the delay and placement targets?

## 8. Later

Ranked queues, parties, outside spectators, more maps, team sizes, modes and regions. Keep room for them; do not let them delay the first release.
