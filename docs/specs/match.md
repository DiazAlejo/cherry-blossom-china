# Match

## Teams and field

Lantern Foxes against Stone Herons, three each; the plastic colours are in the [creative brief](../BRIEF.md#palette). A [private game](hub.md#the-six-spots) with hub players or bots has one to three on each side. A player's start is at their team's end.

The first point starts the Foxes at the west end and the Herons at the east end, and the teams swap ends at every countdown, after a point nobody wins too. `backend/shared/ends.ts` gives each team's end from the point number, online and offline, and the starts and first facing, the ladder each team climbs, the bots and the cut scene all follow it. Nothing on the field says whose end is whose. The score board and the hub's field board keep the Foxes first.

Every field is inside nets and built from the same cover: flats and pop-up tents of fabric on white pipe, in lacquer red, ink and cream with large cherry blossoms, and the bell over its ladder. A flat is thin, and blocks darts and players where it is drawn. Each field has one long row, which stands 0.95 m and cannot be vaulted. `backend/shared/maps.ts` owns the layouts.

| Field | Copies | Size (m) |
|---|---|---|
| Tournament | NXL 2026 World Cup layout | 36.6 x 29.3 |
| Shoot House | The shoot house arena | 45.7 x 36.6 |
| Shipment | The container yard | 45.7 x 36.6 |
| PSP Dallas | PSP Dallas Open 2013 layout | 45.7 x 36.6 |

Offline, the hub's title screen picks the field. Online, new games take fields in turn, except that a hub court keeps its field while the winners stay on.

## Referees

**Planned for later.** Every match, offline or online, has at least two referees. Each uses the existing green plastic army man model and wears a black-and-white striped referee shirt.

## A point

1. The teams swap ends, except before the first point, and everyone returns to their start with a full blaster.
2. A short countdown (the server's is 7 seconds).
3. Play. One dart hit puts a player out. No hit counts on a teammate. There is no respawn until the next point.
4. The point ends; the score updates.
5. The first side to 4 points takes the match and sees the result.

## Winning a point

The bell is the only objective; there is no flag. The server decides the bell, clock and score online.

- A bell hangs over a three-step ladder at each start. You ring the other side's.
- Hold F to climb, about 4 seconds, blaster away. Letting go or being tagged drops you and resets the climb. One climber per ladder.
- The bell, its clapper and its rope are moved by Rapier, in `game/match/bell-swing.js`. The ringing hand draws the rope three times. Each strike of the clapper on the bell is one sound, louder for a harder strike. The swing decides nothing: the point is won when the climb ends.
- From the last step your view looks up at the bell, over the tall flats.
- If one side is all out, the other has 20 seconds to ring; then a short scene rings it for them.

After 3 minutes the side with more players standing wins the point; level sides, or everyone out together, score nothing.

If both sides finish a climb on the same server step, nobody scores and the point is replayed. This is built online.

## Leaving a match

A bot replaces a player who is still disconnected when the next point starts. A player who drops has 20 seconds to reclaim their place: if they return to the same point they are still out if already tagged, and if a bot has taken over they wait until between points. Leaving costs no penalty ([requirements](../REQUIREMENTS.md)).

## Out players

The camera follows a living teammate; click or Space moves to the next. When your side has nobody left, it follows an opponent. Out players cannot move, fire or use objectives. A tagged offline bot drops its current route, walks out at the nearer sideline, then turns toward its own end. When cover comes between the camera and the player it shows, such as the tall flats behind each start, the camera goes round the player to a clear view. A replay's camera does the same.

Before that, an offline match replays your own tag: the last four seconds, seen from behind whoever hit you, with the dart's path marked. It starts 1.7 seconds after the hit. Any key or click ends it, and Replay your tag in Settings turns it off. The match runs on underneath, so the ring scene or the next point cuts the replay short. It draws on the last five seconds of all six players and the darts, sampled 30 times a second into a fixed buffer under 1 MB.

**Planned:** online matches replay a tag from the positions already received, never showing where opponents are now.

## Controls

The table is the default. The Controls tab edits one saved table; each action can take a key, a mouse button, or the wheel. Two actions on the same key show a warning. Restore defaults puts the table back. On-screen prompts name the chosen key. Raw mouse is on by default: the game asks for unadjusted pointer motion and still holds the pointer if the browser refuses it.

| Key | Action |
|---|---|
| W A S D | Move |
| Shift | Sprint |
| Click / Enter | Fire one dart |
| Right click | Aim down the scope |
| Space | Jump or get up; moving into low cover vaults it |
| C, X, Z | Crouch, kneel, crawl; C while sprinting slides, Z while sprinting dives |
| Q, E | Lean |
| R | Swap magazine |
| 1, 2, 3 | Change blaster |
| F (held) | Climb to the other side's bell |
| Esc, M, O | Pause, mute, settings |

From the hip, the same mouse movement turns the view equally far in a match and on the hub range, both when the pointer is held and when dragging.

Through the scope the mouse turns at a share of its speed from the hip, in matches and on the hub range alike: the scope's view divided by the Field of view setting less 4 degrees, times 0.9 and Speed while aiming.

A dive throws you about 2.5 m into prone and takes a short recovery. A vault carries you over cover up to 1.1 m tall in about half a second with the blaster down; taller cover makes the press a plain jump. No dart leaves during either or during the recovery. These distances are starting values to tune by play. `backend/shared/config.ts` owns the numbers of every move.

A lean carries your eye only as far as there is room: it stops short of cover in the way, so your view and your darts stay on your side of a flat. Online, the server's dart flies from the eye of your stance, which does not ease or bob as your view does.

The offline player walks, jumps, dives and vaults using the shared movement rules in 1/60-second steps. The first-person view follows motion between steps and takes mouse look directly from input. Dart origins and cover checks use the completed movement steps, not the view between steps. Shots, points, the bell and bots still run on the existing match clock.

Standing players block each other. Online the one who moves stops or slides past, and the one who stands is not pushed; offline the bots make way for you. The page can draw a tagged player walking off; their server position does not move.

## Blasters

Three Shrike S9, 25 darts loaded, one dart per press. `backend/shared/config.ts` owns the numbers, for the game page and the server.

| Blaster | Dart speed (m/s) | Magazines | Reload (s) |
|---|---|---|---|
| Lantern | 65 | 5 | 1.75 |
| Carbon | 55 | 4 | 1.15 |
| Midnight | 75 | 4 | 2.05 |

A dart flies the same way offline and online, with drag, drop and curve through still air. The park's wind moves what you see and hear, never a dart.

Each blaster keeps its own darts and magazines. Changing to another takes 0.5 seconds, never refills one, and cannot start during a reload.

In a match, a player fires at most 60 darts in a point, one total across all three blasters, and so does a bot, offline and online. Darts left in a magazine that is changed out do not count. The count refills at each countdown, and the panel at bottom right shows what is left. Online the server counts and refuses the 61st shot, and a player who comes back during a point is shown the count, the magazines and the blaster the server holds for them. The hub's range and drill have no limit.

Hip fire is the normal way to shoot, and the scope is optional. In your own game, a hip shot goes toward what the dot covers. It leaves from the muzzle, or from the eye of your stance when cover stands in the muzzle's way or between that eye and the point, so real cover stops it. Online the server's dart, which decides hits, flies along your view from that eye. Spread is .004 from the hip and .0025 scoped. Crouch and kneel take 0.85 of it and prone 0.8. Moving adds .0015 and a jump adds .01; leaning and popping up add nothing. Midnight takes 0.6 of the total. Sprinting blocks fire. The scope has no range marks except Midnight's 30 m mark.

## Bots

Offline bots move between cover, lean, shoot with a real dart path and duck from darts, now and then dive or vault, at Rookie, Club or Pro. They neither see nor shoot through cover, however thin, and hold fire while their muzzle reaches into or past it. The bot navigation grid is centered across midfield, so rounding its width to whole cells doesn’t favor one end. Online bots use the same decisions at Club level and send normal controls to the server. A bot with no darts left stops shooting, stays in cover and still goes for the bell. Match notices and the spectator view mark their names with “(bot)”. Bots never count as accounts or appear in saved player results. Private games use only the chosen seats; the public queue cannot replace their bots.

At Go, each offline bot side draws one opening for the point. Hold spreads into nearby cover. Bell sends the side to cover with one runner among them, who breaks for the opposing ladder once the side has more players standing than the other, or 18 seconds after Go. Flank sends the bots to cover on the same wing, north or south. Middle sends them toward cover near the center lane. For 2.5 seconds, the opening directs the first route, not the bots’ aim, reactions or shots. Then bots still on an opening route take nearby unclaimed cover; bots that reached cover or are acting on a bell climb keep what they are doing. All use the same existing combat decisions. The draw gives a small bonus to openings that won recent points in this match. It uses only the side’s own choices and public results, not the opponent’s position, controls or intended route. Online bots still use the existing opening; the shared brain can apply these plans without changing online inputs.

## Playtests

Every number a playtest may tune has one owner, `backend/shared/config.ts`: moves, eye heights, darts, blasters, spread, rounds and bots. The game page and the server both read it.

**Recording.** Recording in Settings is off until the tester turns it on, and says there what it keeps: every dart, knockout, climb, point and move with its time and place, the game keys pressed, mouse movement and the length of each step. A mark shows while a round is being recorded. A match records a point at a time, and the firing range the time the blaster is out. Rounds stay in the page, at most the last 60, until the tester saves them as a file or leaves. Nothing is sent. Online matches are not recorded.

**Range suggestion.** A fresh offline match counts tags you give and take by distance. At match end, the browser keeps only the worst band for the [hub drill](hub.md#shooting-range). Leaving early or replaying a recorded round does not change the suggestion.

**Watching.** A recorded match round opens from Settings in a tab of its own and is played again by the game's own rules, forward or back one step at a time. The page first plays it through and says whether its darts and knockouts are the recorded ones; it also names each tuned number that has changed since. A round of the firing range is a log only.

**Bot rounds.** `node tools/bot-rounds.mjs` plays rounds between the game's own bots on any field, with a tactic for each side and either side first in every step. It prints the win share with its 95% range, round length, darts, knockout distance and maps of where darts were fired and players fell. The same seed gives the same round. Each seed is played as the point of that number, so the seeds take both ends in turn. The maps reflect events across midfield so that every side attacks to the right, keeping north and south fixed. `node tools/bot-rounds.mjs --balance` plays 1,664 seeds per field with equal Club bots in game order. It reports wins by side and by starting end, and draws separately, and exits unsuccessfully if either side, or either end, wins outside 45–55% of decided rounds on any field. `node tools/bot-rounds.mjs --openings` plays 1,680 seeds per field with every ordered matchup of different plans represented equally and alternating which end each matchup starts from, plus 420 adaptive points per field. It reports Hold against Bell separately, including Bell runners knocked out within 12 seconds of Go and those that started up the ladder. It checks that each opening wins at most 55% of its decided matchups, that each accounts for at most 40% of adaptive picks, that adaptive sides remain within 45–55%, and that Tournament’s median stays between 35 and 55 seconds. A separate Tournament sample checks Rookie, Club and Pro against Club on the same seeds and plan matchups. Recorded points log the openings that ran so outside testers’ guesses can be compared against them after play. Bots cannot establish whether people read the openings, learn or want a rematch.

## Online

The server decides positions, hits and results ([design](../../backend/ARCHITECTURE.md)). A dart is judged against a close copy of the soldier others see, blaster and arms included. In the settled poses the tests sample, every part is within 5 cm of the drawn one. Walking legs count where they are drawn, forward, back and sideways, as do boots left planted by a stop or a turn. The head, arms and blaster ease through stance and sprint changes and when cover stops a slide. The copy can still be farther off during whole-body fades (see the design). Online you walk, shoot, reload and change blaster. Your own dart is drawn the moment you fire, with a spread of its own, and passes through players: only the server's answer puts someone out, shows the tag and plays its sound. Other players' shots are heard from where they stand. When their positions are late, they are drawn moving on for at most 0.1 seconds, never through cover, and then stand still. Their legs are then walked by your own game, so they may not be quite where the server judges them. The server freezes movement during the countdown and after a tag. Players respawn with loaded blasters at the next countdown. Both sides see the same point and match scores; the result and win cue are relative to your side. The result offers a return to your prior hub. A private court holds your place there; a public match returns you there if it has room. Completed scores are saved to the participating profiles.

When nothing new about the other players has arrived for half a second, they stand still and a small sign under the score says the connection stalled. It goes when they move again.
