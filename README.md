# Cherry Blossom China

A browser game of 3 against 3 with foam-dart blasters, played by toy soldiers in a blossom park at golden hour. It is growing into a hub-first game: you arrive in a shared social hub and walk into matches from there.

## Play

Open `index.html` in a desktop browser with an internet connection (Three.js loads from a CDN). It starts in the hub, with the title screen over it: enter the hub to walk to the shooting range, the store and the arena's open entrance straight ahead, which starts a match against bots. The six glowing spots beside it start private games with bots, from 1v1 to 3v3. `hub.html` is the hub, `index.html#match` the match and `index.html#match&size=2v1` one of another size; `hub.html#views` shows the hub's models from fixed viewpoints.

The hub's code is in `game/hub/`: one plain script per section, loaded in the order `hub.html` lists them. Each file puts the names other files use on one shared object, `hub`, so they stay out of the game's global scope.

With the server running, `hub.html` also shows the other players of an online hub. That server runs only on a local computer so far: see [backend/README.md](backend/README.md).

## Documents

| Document | Holds |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Goal, audience, release scope, milestones and open questions |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Numbered requirements, each Built, Partly or Planned |
| [docs/specs/match.md](docs/specs/match.md) | Match rules, controls, blasters and bots |
| [docs/specs/hub.md](docs/specs/hub.md) | Hub, matchmaking, private games, store and accounts |
| [docs/specs/look-and-performance.md](docs/specs/look-and-performance.md) | Characters, light, sound and speed targets |
| [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md) | Server design and networking |
| [AGENTS.md](AGENTS.md) | Rules for anyone changing the code |

## Check

- Game: `node --test tests/game-menus-and-body.test.mjs tests/game-moves-and-replays.test.mjs tests/levels.test.mjs tests/hub.test.mjs tests/bell.test.mjs` needs Node 24 and Playwright's Chromium (`npx playwright install chromium`).
- Online play: `npm ci` in `backend/`, then `node --test tests/online.test.mjs tests/hub-online.test.mjs` from the root.
- Server: `npm run check` in `backend/`.
