# Hub, matchmaking and accounts

## Hub

About 10-15 players. A new arrival joins the fullest hub with room. Players see each other in third person, talk with preset quick chat and emotes, and show off their soldier and vest. There is no free text or voice chat.

**Layout:** spawn temple in the middle with its ground floor open, store on the left, shooting range on the right, the arena at the top, through a big red gate. Behind the gate you walk all the way around the playing field; a net keeps you off it, with a framed opening at mid-court, facing the gate, that stays shut. Trees and a neon city ring it and cannot be entered.

**Sign-in screen:** on a browser the server does not know, the game first shows Sign in with Google, Continue as guest, and a field for a link code. A known browser goes straight to the title. When no server answers within four seconds the title shows without it, and you walk alone.

**Title screen:** the game opens in the hub with the title over it. It holds the vest, the bots' level and the field for a match against bots, your profile, settings and controls, and one press starts the walk. It has no way to start a match: you walk to a spot beside the field. Esc brings it back. Walking the park is not offered.

**Today:** the game starts in `hub.html`, a third-person walk through the temple, store and range. Walking through the red gate starts nothing. Spots beside the field open the private game menu, with a choice to join the public queue when online. Signed in or as a guest, you join an online hub: up to 14 other players are there too, green soldiers in their own vests with their names above them, and the server walks everyone between the hub's real walls. The server runs locally only for now; if the connection ends you walk on alone. When you navigate away, the other players stop seeing your soldier, even if the browser keeps the page for Back.

**Watching from the walkway:** when a private match runs in this hub, you see its soldiers and a simplified version of its cover through the net. Tagged players leave the view until the next point. The scoreboard above the closed mid-court gate shows both teams’ score, the final score briefly, or an idle message. You keep walking in third person; there is no spectator seat, camera or match control. Public queue matches and offline practice have no shared field in the hub.

**Graphics recovery:** if the browser loses the hub’s graphics context, the hub stops and explains what happened. It closes any firing-range round under way and lets the tester save unsaved rounds as a file before reloading. Reload the hub starts it again from the usual opening screen.

**Your own soldier:** the camera follows behind the right shoulder of your green soldier, in your vest. It moves in when a wall is behind you and never goes through one.

**Quick chat and emotes:** T opens a list of nine lines and B one of six emotes: wave, salute, point, cheer, dance and bow. A number key picks one and closes the list, and you can keep walking meanwhile. A line shows in a bubble over your soldier for 4.5 seconds, and an emote is played by the soldier itself. The server relays both to the hub and drops repeats faster than about one a second per player. Both keys can be changed in Settings. Walking alone, only you see them. There are none in matches.

## Shooting range

Press G for free practice inside the shooting area. The blaster goes away on leaving it. While it is out the view is first person, as in a match. The three blaster keys switch between Lantern, Carbon and Midnight, with the same dart flight, spread and reloads as in matches. Targets react to hits.

At the firing line, press V to set up a 30-second drill. Choose All or practise Near (under 12 m), Middle (12 to under 20 m) or Far (20 m and beyond), grouped by each target's resting position from the line. The drill uses the same 13 targets and runs their rails. Hit the marked target to move the mark. The timer, targets and darts advance in fixed steps. Darts already in the air at the buzzer can still count. The live tally and final list show darts fired, marked targets hit and the distance to the marked target at each shot, even on a miss. V stops a running drill; leaving the shooting area also stops it.

Range play counts toward nothing. The score is shown at the end and forgotten when dismissed; it does not earn anything or affect other players. Only a practice suggestion may carry over: after a complete offline match, the game suggests the distance band with the biggest excess of tags taken over tags given. It keeps just the band in this browser, not the match tally. If no band went worse, there is no suggestion.

## Online matches

**Today:** step on any spot beside the field while in an online hub and choose **Join public queue** to look for a match of six. The screen shows how many players are waiting. Leave queue or Esc takes you back to the field if a match has not been made. Once matched, the game connects to your server room. The online result returns you to the same hub if it has room, or to another if it has filled.

A full queue starts right away. Otherwise, after the first active player waits 20 seconds, a new match fills empty places with bots. A player matched to an open bot place in an existing match waits until the next point if a point is live. No ratings or parties.

## The six spots

Matches start from six green spots outside the net on the gate's side of the field: three left and three right of the mid-court opening. Step on a left spot to play as the Lantern Foxes or a right spot to play as the Stone Herons. The menu shows players on both sides and lets anyone on a spot add bots, up to three players or bots per side. Changes to the players or bot counts clear everyone’s ready state. Step off or press Esc to release your spot.

**Today, offline:** stepping on any spot opens a menu over the view: none to two bots with you, one to three against you, Ready up to start, Step off or Esc to go on walking. The bots' level and the field are the title screen's.

One private court runs per online hub. Once everyone on a spot is ready and both sides have someone to play, the room starts at the chosen size. For the first match on an open court, if all players are ready but the other side stays empty for 20 seconds, one bot fills it. The public queue cannot fill private seats.

After a private result, players return to that court's hub. The winners keep their side, field and bots; the other side is the only **Next** team slot, entered from its existing three green spots. Returning winners go straight to the court menu. The next match requires a challenger and everyone to ready up; bots cannot take the Next slot by themselves. Winners can leave the court, and an unclaimed winner's place lapses after the one-minute return window. If the last human winner leaves or lapses, the court reopens to both sides. Invite links are not available.

## Store

Coins are earned by playing and can also be bought with real money. **Planned:** the store shows price and what you own before buying, and a retried purchase charges once. Looks change no stats. Only signed-in players can use the store. What is on sale, the prices and the payment provider are [open](../PRD.md#7-open-questions).

## Accounts

Everyone has a profile: a searchable name#1234, the vest they wear and their stats, which show completed online matches and wins. A new player gets a made-up name, never the one Google has.

- **Guest:** the profile belongs to the browser, known by a random key it keeps, never by IP address. A link code, good once and for 10 minutes, gives the profile to another browser. Clearing the browser's data loses it, unless another device is linked.
- **Signed in with Google:** the profile belongs to the Google account and follows it to any browser. The server keeps only the id Google gives the player, not the email or name. A guest who signs in keeps their profile; if that Google account already has one, the browser changes to it and the guest's is not merged.
- **Names:** 3 to 16 Latin letters, digits, spaces, _ and -, with at least one letter. Rude words are refused in English and Spanish, also when spelled with digits or drawn-out letters. The number stays the same after a rename unless it is taken under the new name.

| | Guest | Signed in with Google |
|---|---|---|
| Walk and play bots | Yes | Yes |
| Hub and matchmaking | Yes | Yes |
| Private games | Yes | Yes |
| Store (Planned) | No | Yes |
| Saved on the server | Name, vest and stats | Name, vest and stats; bought items (Planned) |

The server's enforcement is in [`backend/shared/access.ts`](../../backend/shared/access.ts). The data is described in [DATABASE.md](../DATABASE.md).

## Server numbers in use

Ticket into a room: 30 seconds, one use. Return after a drop: 20 seconds. A match with six human places waits at most 30 seconds for missing players. A public match formed with bots starts its countdown when the first player connects. A private match gives its human players up to 30 seconds to connect before a bot takes a missing place. A queued player who stops asking is dropped after 10 seconds. `backend/shared/config.ts` owns these.
