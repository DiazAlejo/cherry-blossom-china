# Multiplayer backend

The server side of the game: one Cloudflare Worker with three kinds of rooms, run locally. It is not connected to the game yet and nothing here is deployed. The design is in [ARCHITECTURE.md](ARCHITECTURE.md).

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
npm run sim -- --match 6 --hub 20 --seconds 30
```

## Check it

```sh
npm run check   # types, then every test; about three minutes
```

The end-to-end tests start their own server with throwaway storage, so `npm run dev` need not be running.

## Layout

| Folder | Holds |
|---|---|
| `shared/` | Rules, movement, darts, cover, binary messages and the browser's netcode. No Three.js or Cloudflare imports. |
| `server/` | The Worker, the lobby, hub and match rooms, tickets. |
| `tools/` | Simulated players and the test page. |
| `migrations/` | Database tables. |
