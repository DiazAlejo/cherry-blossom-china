# Match

## Teams and field

Lantern Foxes (orange) against Stone Herons (teal), three each. A player's start is at their team's end.

Every field is inside nets and built from the same Japanese cover pieces. `backend/shared/maps.ts` owns the layouts.

| Field | Copies | Size (m) |
|---|---|---|
| Tournament | NXL 2026 World Cup layout | 36.6 x 29.3 |
| Shoot House | The shoot house arena | 45.7 x 36.6 |
| Shipment | The container yard | 45.7 x 36.6 |
| PSP Dallas | PSP Dallas Open 2013 layout | 45.7 x 36.6 |

Offline, the title screen picks the field. Online, each new match room takes the next one.

## A point

1. Everyone returns to their start with a full blaster.
2. A short countdown (the server's is 7 seconds).
3. Play. One dart hit puts a player out. No hit counts on a teammate. There is no respawn until the next point.
4. The point ends; the score updates.
5. The first side to 4 points takes the match and sees the result.

## Winning a point

Only ringing a bell scores. Built offline; the server does not judge it yet.

- A bell hangs over a three-step ladder at each start. You ring the other side's.
- Hold F to climb, about 4 seconds, blaster away. Letting go or being tagged drops you and resets the climb. One climber per ladder.
- If one side is all out, the other has 20 seconds to ring; then a short scene rings it for them.

After 3 minutes the side with more players standing wins the point; level sides, or everyone out together, score nothing.

## Out players

The camera follows a living teammate; click or Space moves to the next. Out players cannot move, fire or use objectives.

## Controls

The table is the default. The Controls tab edits one saved table; each action can take a key, a mouse button, or the wheel. Two actions on the same key show a warning. Restore defaults puts the table back. On-screen prompts name the chosen key. Raw mouse is on by default: the game asks for unadjusted pointer motion and still holds the pointer if the browser refuses it.

| Key | Action |
|---|---|
| W A S D | Move |
| Shift | Sprint |
| Click / Enter | Fire one dart |
| Right click | Aim down the scope |
| Space | Jump or get up |
| C, X, Z | Crouch, kneel, crawl; C while sprinting slides |
| Q, E | Lean |
| R | Swap magazine |
| 1, 2, 3 | Change blaster |
| F (held) | Climb to the other side's bell |
| Esc, M, O | Pause, mute, settings |

## Blasters

Three Shrike S9, 25 darts loaded, one dart per press. The tables in `game/blaster/blasters.js` and `backend/shared/darts.ts` own the numbers.

| Blaster | Dart speed (m/s) | Magazines | Reload (s) |
|---|---|---|---|
| Lantern | 39.6 | 5 | 1.75 |
| Carbon | 29 | 4 | 1.15 |
| Midnight | 50.3 | 4 | 2.05 |

**Planned:** shots go where the dot points while running, sidestepping, leaning and popping from cover, with a small steady penalty for moving; aiming down the scope stays optional; the scope loses its 15/20/25 markers; darts fly faster, a little under paintball speed.

## Bots

Offline bots move between cover, lean, shoot with a real dart path and duck from darts, at Rookie, Club or Pro. **Planned:** the same bot logic fills online places and private games, sends the same input a player does, knows nothing extra and is marked as a bot.

## Online

The server decides positions, hits and results ([design](../../backend/ARCHITECTURE.md)). The game's online mode only walks today.
