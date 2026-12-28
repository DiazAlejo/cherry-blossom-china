# Cherry Blossom China

A browser game of 3 against 3 with foam-dart blasters, played by toy soldiers in a blossom park at golden hour. It is growing into a hub-first game: you arrive in a shared social hub and walk into matches from there.

## Play

Run `npm install` once in this folder, then `npm start`. It serves the game at http://localhost:5173/ and opens it in your browser. Three.js and the models come from the build, so the game needs no internet to load; online play needs the server in [backend/](backend/README.md). The game starts in the hub, with the title screen over it: enter the hub to walk to the shooting range, the store and, through the red gate straight ahead, all the way around the netted playing field. The six green spots beside the field let players in the same hub ready up for a private match, add bots or join the public queue. The public queue fills empty places with bots after 20 seconds. Offline the spots set up bot matches from 1v1 to 3v3. `hub.html` is the hub, `index.html#match` the match and `index.html#match&size=2v1` one of another size; `hub.html#views` shows the hub's models from fixed viewpoints. `npm run build` writes the pages to `dist/`, and `npm run preview` serves that build.

The hub's code is in `game/hub/`: one plain script per section, loaded in the order `hub.html` lists them. Each file puts the names other files use on one shared object, `hub`, so they stay out of the game's global scope.

With the server running, the game first asks you to sign in with Google or continue as a guest, and then shows the other players of an online hub. That server runs only on a local computer so far: see [backend/README.md](backend/README.md).

## Folders

| Path | Holds |
|---|---|
| `index.html` | The match page: `index.html#match`, and `index.html#match&size=2v1` for another size |
| `hub.html` | The hub page; `hub.html#views` shows the hub's models from fixed viewpoints |
| `character.html`, `blaster.html` | The source pages for the soldier and blaster models |
| `models.bin`, `models.js` | The models, packed with meshoptimizer, and the tables that describe them; made from those two pages by `tools/bake-models.mjs`, never edited by hand |
| `game/` | The game's scripts: `world/`, `player/`, `blaster/`, `match/`, `record/` (recording and watching rounds) and `ui/`, plus `online.js` and `net-shared.js` (the server's netcode, built from `backend/shared/`) |
| `game/hub/` | The hub's scripts, one per section, loaded in order by `hub.html` |
| `backend/` | The server: `server/` (the Worker and its rooms), `shared/` (rules the game also uses), `migrations/` (database changes), `tools/` and `test/` |
| `tests/` | Browser and online tests for the game and the hub |
| `tools/` | Model baking, hub and soldier shape baking, the frame measuring command, the size budget check, bot rounds (`node tools/bot-rounds.mjs --help`) and the Chromium launchers |
| `ci/` | The size budget limits |
| `docs/` | What the game is for, what it must do and how it is built and launched |
| `.github/workflows/` | The GitHub checks run on pushes and pull requests |

## Documents

| Document | Holds |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Goal, audience, release scope, milestones and open questions |
| [docs/BRIEF.md](docs/BRIEF.md) | Who the game is for, what the design must accomplish, the palette and the references |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Numbered requirements, each Built, Partly or Planned |
| [docs/specs/match.md](docs/specs/match.md) | Match rules, controls, blasters and bots |
| [docs/specs/hub.md](docs/specs/hub.md) | Hub, matchmaking, private games, store and accounts |
| [docs/specs/look-and-performance.md](docs/specs/look-and-performance.md) | Characters, light, sound and speed targets |
| [docs/DATABASE.md](docs/DATABASE.md) | Tables today and planned, migrations, and where each kind of data lives |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Local, private test and public sites; releases, undo, cost and the launch checklist |
| [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md) | Server design and networking |
| [AGENTS.md](AGENTS.md) | Rules for anyone changing the code |

## Check

- Performance: `node tools/measure-frames.mjs --level low --no-memory` times the usual match and hub replays. Add `--points` to include a point ending and the next point starting. Add `--profile <directory>` to write Chromium CPU profiles that can be opened in DevTools. Use `--no-draw` with profiles on a software-only runner to keep WebGL draw calls out of the measurement. Use a separate run without the profiler on the reference hardware to measure frame pacing.

- Game: `npm install` in the root and `npm ci` in `backend/`, then `node --test tests/game-menus-and-body.test.mjs tests/game-moves-and-replays.test.mjs tests/gait.test.mjs tests/pose-changes.test.mjs tests/first-person-feel.test.mjs tests/levels.test.mjs tests/hub.test.mjs tests/bell.test.mjs tests/record.test.mjs` needs Node 24 and Playwright's Chromium (`npx playwright install chromium`).
- Online play: in `backend/`, run `npm ci`, then `npm run build:page && npm run package:assets` to prepare the Worker’s static files. Run `node --test tests/sign-in.test.mjs tests/online.test.mjs tests/hub-online.test.mjs` from the root.
- Server: `npm run check` in `backend/`.
- Offline side balance: `node tools/bot-rounds.mjs --balance` runs 416 seeds per field with equal Club bots and checks the 45–55% bar for each side and each starting end among decided rounds. Add `--out` with a folder to keep dart and knockout maps and round logs. This is a long, draw-disabled study, not a frame-rate test or a pull-request gate.
- Speed: `node tools/measure-frames.mjs` replays a seeded match on each field at each graphics level and a walk through a hub of 15 soldiers. It reports the median, 95th and 99th percentile gaps between drawn frames, late frames, draw calls, triangles, main-thread time and Low match memory after 30 points. Use `--field dallas --level low --no-hub --no-memory` for one scene or `--json results.json` to save the results. Compare runs on the same computer with other programs closed, at the same power setting. Check that `replay` (the final position signature) matches before comparing timings.
- Hub graphics: `node --test tests/hub-recovery.test.mjs tests/hub-pond.test.mjs` with the root dependencies and Playwright’s Chromium.
- GitHub runs the server tests, the hub koi path test (`node --test tests/koi.test.mjs`), the pond graphics check and the size budget on every pull request, and the two `game-` suites, the gait and pose suites, the first-person, recording and range drill suites when the change is risky. The sign-in job runs the sign-in, field spot matchmaking, private field view and hub graphics recovery tests when the server, sign-in or hub startup changes. A merge to `main` runs whichever of these has not passed on the same files; merges close together share a run. The full hub, online, bell and level suites run nightly. For a focused manual CI run, set `bell_hub_revision` to the full commit SHA to run only `tests/bell.test.mjs` and `tests/hub.test.mjs` on that revision. Leave it empty for the full manual run.
