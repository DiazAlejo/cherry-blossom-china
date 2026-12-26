// The game's hub with a place in the online one, for trying it on this computer until the game has a sign-in:
//   npm run hub -- Ines       then open the address it prints within 30 seconds; each works once
import { pathToFileURL, fileURLToPath } from 'node:url';
import { joinHub, signIn, socketUrl } from './client.ts';
import { localKey } from './sim.ts';

const base = 'http://127.0.0.1:8787';
const player = await signIn(base, process.argv[2] ?? 'Player', process.env.DEV_SIGN_IN_KEY ?? localKey());
const { ticket } = await joinHub(base, player);
console.log(`${pathToFileURL(fileURLToPath(new URL('../../hub.html', import.meta.url))).href}#room=${socketUrl(base, ticket)}`);
