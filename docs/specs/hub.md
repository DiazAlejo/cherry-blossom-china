# Hub, matchmaking and accounts

## Hub

About 10-15 players. A new arrival joins the fullest hub with room. Players see each other in third person, talk with preset quick chat and emotes, and show off their soldier and vest. There is no free text or voice chat.

**Layout:** spawn temple in the middle with its ground floor open, store on the left, shooting range on the right, the arena at the top, through a big red gate. Behind the gate you walk all the way around the playing field; a net keeps you off it, with a framed opening at mid-court, facing the gate, that stays shut. Trees and a neon city ring it and cannot be entered.

**Title screen:** the game opens in the hub with the title over it. It holds the vest, the bots' level and the field for a match against bots, settings and controls, and one press starts the walk. It has no way to start a match: you walk to a spot beside the field. Esc brings it back. Walking the park is not offered.

**Today:** the game starts in `hub.html`, a third-person walk through the temple, store and range, open to everyone until sign-in exists. Walking through the red gate starts nothing; the spots beside the field start matches against bots, with no queue, and every way out of a match leads back to the hub. With a place in an online hub, up to 14 other players are there too, green soldiers in their own vests with their names above them, and the server walks everyone between the hub's real walls. The page has no sign-in, so such a place comes only from a local server for now; if the connection ends you walk on alone.

**Your own soldier:** the camera follows behind the right shoulder of your green soldier, in your vest. It moves in when a wall is behind you and never goes through one.

## Shooting range

The blaster comes out inside the shooting area and goes away on leaving it. While it is out the view is first person, as in the matches it practises for. Targets react to hits. Range play counts toward nothing.

## Online matches

**Today:** the server's queue is not joined from the hub.

**Planned:** stepping on a spot beside the field starts matchmaking. Six places are filled by people first; after 15-30 seconds bots take the rest. You can leave the queue before the match is made. No ratings or parties. After the match you return to the same hub, or another if yours has filled.

## The six spots

Matches, online and private, start from six green spots outside the net on the gate's side of the field: three left and three right of the mid-court opening, right beside it. Stepping on one opens a menu to ready up with the players on the spots or add bots, in any size up to 3v3, such as 1v1 or 2v2. Each hub has one private game room. Online spots come first; an invite link to a private game comes later.

**Today:** the spots work offline. Stepping on any of them opens a menu over the view: none to two bots with you, one to three against you, Ready up to start, Step off or Esc to go on walking. The bots' level and the field are the title screen's.

**Planned:** playing with the people on the other spots, and the one private room per hub.

## Store

Coins are earned by playing and can also be bought with real money. **Planned:** the store shows price and what you own before buying, and a retried purchase charges once. Looks change no stats. Only signed-in players can use the store. What is on sale, the prices and the payment provider are [open](../PRD.md#7-open-questions).

## Accounts

Guests keep a device profile: a searchable name#1234, saved stats and a one-time link code that adds another device (Planned). Signed-in players will sign in with Google (Planned; a local stand-in is used until then). The rules below are the decided ones; the server enforces only the first row today.

| | Guest | Signed in with Google |
|---|---|---|
| Walk and play bots | Yes | Yes |
| Hub, matchmaking and private games | Yes (Planned) | Yes (Planned) |
| Store | No | Yes (Planned) |
| Saved on the server | Device profile and stats (Planned) | Account, items and stats (Planned) |

The server's enforcement is in [`backend/shared/access.ts`](../../backend/shared/access.ts). The device profile and its data are in [DATABASE.md](../DATABASE.md).

## Server numbers in use

Ticket into a room: 30 seconds, one use. Return after a drop: 20 seconds. A new match waits 30 seconds for missing players. A queued player who stops asking is dropped after 10 seconds. `backend/shared/config.ts` owns these.
