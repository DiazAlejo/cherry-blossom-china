# Hub, matchmaking and accounts

## Hub

About 10-15 players. A new arrival joins the fullest hub with room. Players see each other in third person, talk with preset quick chat and emotes, and show off their soldier and vest. There is no free text or voice chat.

**Layout:** spawn temple in the middle with its ground floor open, store on the left, shooting range on the right, the arena with its big open 3v3 entrance at the top, the playing field in view through it. Trees and a neon city ring it and cannot be entered.

**Title screen:** the game opens in the hub with the title over it. It holds the vest, the bots' level and the field for a match against bots, settings and controls, and one press starts the walk. It has no way to start a match: you walk to the arena entrance or a private game spot. Esc brings it back. Walking the park is not offered.

**Today:** the game starts in `hub.html`, a first-person walk through the temple, store and range, open to everyone until sign-in exists. Walking through the arena entrance starts a match against bots at once, with no queue, and every way out of a match leads back to the hub. With a place in an online hub, up to 14 other players are there too, green soldiers in their own vests with their names above them, and the server walks everyone between the hub's real walls. The page has no sign-in, so such a place comes only from a local server for now; if the connection ends you walk on alone.

## Shooting range

The blaster comes out inside the shooting area and goes away on leaving it. Targets react to hits. Range play counts toward nothing.

## Online matches

Walking straight through the arena entrance starts matchmaking. Six places are filled by people first; after 15-30 seconds bots take the rest. You can leave the queue before the match is made. No ratings or parties. After the match you return to the same hub, or another if yours has filled.

## Private games

Six spots by the entrance, three on each side. Stepping on one opens a menu to ready up with the players on the spots or add bots, in any size up to 3v3, such as 1v1 or 2v2. Each hub has one private game room.

**Today:** the spots work offline. Stepping on any of them opens a menu over the view: none to two bots with you, one to three against you, Ready up to start, Step off or Esc to go on walking. The bots' level and the field are the title screen's. Playing with the people on the other spots is planned.

## Store

Coins are earned by playing and can also be bought with real money. The store shows price and what you own before buying, and a retried purchase charges once. Looks change no stats. What is on sale, the prices and the payment provider are [open](../PRD.md#7-open-questions).

## Accounts

| | Guest | Signed in |
|---|---|---|
| Walk and play bots | Yes | Yes |
| Hub, store, matchmaking | No | Yes |
| Anything saved on the server | No | Yes |

## Server numbers in use

Ticket into a room: 30 seconds, one use. Return after a drop: 20 seconds. A new match waits 30 seconds for missing players. A queued player who stops asking is dropped after 10 seconds. `backend/shared/config.ts` owns these.
