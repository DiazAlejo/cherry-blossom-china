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

The test page asks for `DEV_SIGN_IN_KEY` from `.dev.vars`. That stand-in sign-in is used until Google or another provider is registered.

Simulated players, against the running server:

```sh
npm run sim -- --match 6 --hub 15 --seconds 30
```

## Walk in the hub from the game

`hub.html#room=<ws address with a ticket>` opens the hub with the other players in it; without a room you walk it alone. The game has no sign-in yet, so this prints such an address for a name of your choice, against the running server:

```sh
npm run hub -- Ines
```

Open it within 30 seconds; it works once. Do it again with another name for a second window, or run the simulated players to fill the hub. The server needs `ALLOWED_ORIGINS=null`, as below. `tests/hub-online.test.mjs` does all of this by itself.

## Walk in a match from the game

The game's online mode is off unless its address names a room: `index.html#room=<ws address with a ticket>`. A ticket comes from the match queue, which needs six players, and works once. It names the match's field: open the page with the room already in its address, or the page reloads to build that field and Play must be pressed again. `tests/online.test.mjs` does all of this with two browser windows: `node --test tests/online.test.mjs` from the repository root, after `npm ci` here.

A page opened from disk names `null` as its origin, so a local server needs `ALLOWED_ORIGINS=null` in `.dev.vars`. Never set that on a deployed server: any sandboxed page can claim it.

Add `#debug&lag=80&jitter=10&hold=200` before `&room=` to add that many milliseconds of round trip, of uneven arrival and of a stop every five seconds, and to show ping, correction size and time without fresh data.

After moving, adding or removing a wall or floor in `game/hub/`, run `node tools/bake-hub-shape.mjs` from the repository root and commit `shared/hub-shape.ts`: it is what the server walks.

After changing `shared/`, run `npm run build:game` and commit `game/net-shared.js`.

## Check it

```sh
npm run check   # types, then every test; about three minutes
```

The end-to-end tests start their own server with throwaway storage, so `npm run dev` need not be running.

## Layout

| Folder | Holds |
|---|---|
| `shared/` | Rules, fields, movement, darts, cover, binary messages and the browser's netcode. No Three.js or Cloudflare imports. |
| `server/` | The Worker, the lobby, hub and match rooms, tickets. |
| `tools/` | Simulated players and the test page. |
| `migrations/` | Database tables. |
