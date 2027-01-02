# Multiplayer backend

The server side of the game: one Cloudflare Worker with three kinds of rooms, run locally. The game can walk in a local hub or match; nothing here is deployed. The design is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

Needs Node 24 or newer. No Cloudflare account.

```sh
cd backend
npm install
npm run setup   # writes .dev.vars with local secrets, once
npm run dev     # http://localhost:8787 is a plain test page
```

Sign-in is limited to 30 a minute from one address, so a second large simulation within a minute can be refused.

The test page asks for `DEV_SIGN_IN_KEY` from `.dev.vars`. That stand-in sign-in is for the test page, tests and simulated players.

Simulated players, against the running server:

```sh
npm run sim -- --match 6 --hub 15 --seconds 30
```

## Walk in the hub from the game

With the server running, `npm start` in the repository root opens the game on its sign-in screen; continuing as a guest or signing in with Google joins a local hub. Another browser, or a private window, is a second player, and the simulated players fill the hub. Vite passes the page's calls on to `http://127.0.0.1:8787`; set `GAME_SERVER` to use another server. Without a server the game goes straight to its title and you walk alone.

The Google button uses `GOOGLE_CLIENT_ID` in `wrangler.jsonc`, a public value. The registration at Google lists the page addresses it works from. Locally that is `http://localhost`, on any port; Google refuses the button at `http://127.0.0.1`.

`hub.html#room=<ws address with a ticket>` skips the sign-in and takes the place that ticket gives.

## Play a match from the game

The hub opens the online match automatically when its queue assigns a room. To open a match room by hand, use `index.html#room=<ws address with a ticket>`. A ticket comes from the match queue, which needs six players, and works once. It names the match's field: open the page with the room already in its address, or the page reloads to build that field and Play must be pressed again. `tests/online.test.mjs` does all of this with two browser windows: `node --test tests/online.test.mjs` from the repository root, after `npm ci` here.

The game's pages come from Vite at `http://localhost:5173` (`npm start` in the repository root), so a local server needs `ALLOWED_ORIGINS=http://localhost:5173` in `.dev.vars`. Never allow `null` on a deployed server: any sandboxed page can claim it.

Add `#debug&lag=80&jitter=10&hold=200` before `&room=` to add that many milliseconds of round trip, of uneven arrival and of a stop every five seconds, and to show ping, correction size and time without fresh data.

After moving, adding or removing a wall or floor in `game/hub/`, run `node tools/bake-hub-shape.mjs` from the repository root and commit `shared/hub-shape.ts`: it is what the server walks.

After changing how a soldier is posed, in `game/player/` or `game/online.js`, run `node tools/bake-soldier-shape.mjs` and commit `shared/soldier-shape.ts`: it is what darts hit online.

## Check it

```sh
npm run check   # types, then every test; about three minutes
```

The end-to-end tests start their own server with throwaway storage, so `npm run dev` need not be running. CI runs `test/e2e.test.ts` separately from the other backend tests so the test Workers do not compete during the room pacing check. For a focused run from this directory, use `node --test --test-name-pattern='six players move together' test/e2e.test.ts`.

The six-player check keeps the 57–63 Hz room tick bounds and reports the room's tick count and elapsed server time, time dropped after late wakeups, and client-observed rates. A low room rate with dropped time means the room fell behind on that run, not that WebSockets merely arrived late. A healthy room rate with a lower client-observed rate points to delivery or client scheduling instead. Neither result measures the production runtime.

## Layout

| Folder | Holds |
|---|---|
| `shared/` | Rules, fields, movement, darts, cover, binary messages and the browser's netcode. No Three.js or Cloudflare imports. |
| `server/` | The Worker, the lobby, hub and match rooms, tickets. |
| `tools/` | Simulated players and the test page. |
| `migrations/` | Database tables. |
