# Project practices

## Stack
- three.js 0.188: the scene, the models and the view. Built.
- Rapier: player movement on the page and the server, the server's cover checks for darts, and the bell's swing on the page. Built. Dart flight keeps its own formula.
- postprocessing: runs the match's screen effects (`game/world/effects.js`) and the hub's High finish (`game/hub/14c-finish.js`) with the game's own shaders. They share the pass base and highlight filter in `game/world/screen-passes.js`. Its present release lists Three.js below 0.188; `package.json` lets it take ours, and that override goes once a release lists 0.188. Built.
- meshoptimizer: simplifies and packs the models the bake tool writes, and unpacks them in the pages. Built.
- Vite 8: builds and serves the pages (`npm start`, `npm run build`); `vite.config.js` joins the plain scripts of each page. Built.
- Playwright 1.66.1: the browser tests and tools, on Playwright's own Chromium, except the online suite. That suite still drives Chromium itself through tools/chromium.mjs, because its pages stall under Playwright on GitHub. Built.

## Reuse
- Reuse existing code that works instead of rewriting it; extend or share it. Before building a new system, look for an existing one we can reuse or extend.
- Make it work first, then optimize. Measure before and after an optimization.

## Assets
- character.html and blaster.html are the source of the models. After changing either, run tools/bake-models.mjs and commit models.js and models.bin with it. Never edit either by hand.
- Run the bake and browser tests with Playwright's Chromium, not the installed Google Chrome. The bake finds it in Playwright's cache by itself.
- After moving, adding or removing a wall or floor in game/hub/, run tools/bake-hub-shape.mjs and commit backend/shared/hub-shape.ts: the server walks that shape.
- After changing how a soldier is posed in game/player/ or game/online.js, run tools/bake-soldier-shape.mjs and commit backend/shared/soldier-shape.ts: online darts hit that shape.
- All pages use one Three.js version, from the root package.json. Upgrade them together.
- The game's plain scripts are listed in each page's HTML, in load order. Add a new file there, after the files it needs.
- Draw repeated things with instancing or merged geometry.

## Game logic
- Anything that decides an outcome advances in bounded time steps, never by drawing speed.
- Keep match rules free of drawing and Cloudflare code, and pass time in.
- Where the game page must copy server code or numbers, change both together and add a test that compares them.

## Online matches
- The server decides positions, hits and results. The browser sends what the player wants to do.
- Predict your own movement; draw others slightly in the past.
- Raise the protocol version when a message layout changes. Reject malformed or excessive messages.

## Server
- Keep secrets out of the repository. Change the database with a new migration file.
- Run npm run check in backend/ before pushing a change to the server or to code it shares with the game.
- Before any public deploy: turn on logs, limit sign-in requests, allow only known site origins, leave DEV_SIGN_IN_KEY unset and measure on Cloudflare.

## Validation
- The required, conditional and scheduled test gate is defined by `.github/workflows/ci.yml` and the README's Check section. Use focused local checks for changed behavior or native evidence; do not duplicate full hosted suites locally. Keep the server pre-push check above, and when adding or editing a test, show that it fails against the behavior it is meant to reject, following the project's test rules.
- For required native Low pacing evidence, use the README Check section's Speed procedure to collect draw-enabled timing samples. Require a fresh quiet reading and matched before-and-after samples; an empty reservation list alone does not establish quiet. If admission fails, report one handoff to the first mate naming the slot owner and exact condition for resuming, while independent work continues. Do not infer permission for an awake assertion or change existing priorities, task holds or merge conditions.

## Product documents
- [docs/PRD.md](docs/PRD.md) says what the game is for and what the first release holds. [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) numbers each requirement. [docs/specs/](docs/specs/) gives the rules in detail. [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md) is the server's design.
- Read the parts your work touches before you start, and build toward them. The game is hub-first.
- Read [docs/BRIEF.md](docs/BRIEF.md) before visual work, [docs/DATABASE.md](docs/DATABASE.md) before a migration and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) before a deploy.
- "Built" means on main today. Code that differs from a "Planned" rule is work still to do, not the rule.
- A change that builds or alters a requirement updates its status and spec in the same change.
- Do not settle an open question in [docs/PRD.md](docs/PRD.md) by yourself. Ask, then record the answer.
- Split work into vertical slices: each works on its own, can be built in parallel, and fits with the others.
