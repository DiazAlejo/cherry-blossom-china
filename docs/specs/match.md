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

The camera follows a living teammate; click or Space moves to the next. When your side has nobody left, it follows an opponent. Out players cannot move, fire or use objectives. When cover comes between the camera and the player it shows, such as the tall flats behind each start, the camera goes round the player to a clear view. A replay's camera does the same.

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

The offline player walks, jumps, dives and vaults using the shared movement rules in 1/60-second steps. The first-person view follows horizontal motion between steps and takes mouse look directly from input. Shots, points, the bell and bots still run on the existing match clock.
