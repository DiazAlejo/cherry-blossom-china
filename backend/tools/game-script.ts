// The browser netcode of backend/shared as one classic script for the game page, which is not built:
//   npm run build:game
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

export const GAME_SCRIPT = fileURLToPath(new URL('../../game/net-shared.js', import.meta.url));

export async function gameScript(): Promise<string> {
  const result = await build({
    stdin: {
      contents: "export { RoomClient } from './netcode.ts'; export { webSocketTransport, faultyTransport } from './transport.ts'; export { MAPS, mapOf, placements, ticketMap } from './maps.ts'; export { emptyMove, runDown, step } from './movement.ts'; export { clearSolids, floorAt, HUB_BOUNDS, HUB_MOVE } from './hub.ts'; export { HUB_CAPACITY, NO_TEAM, VESTS } from './config.ts';",
      resolveDir: fileURLToPath(new URL('../shared/', import.meta.url)), sourcefile: 'game-entry.ts', loader: 'ts',
    },
    bundle: true, format: 'iife', globalName: 'NetShared', target: 'es2022', charset: 'utf8', write: false, logLevel: 'warning',
    banner: { js: "'use strict';\n// Generated from backend/shared by `npm run build:game` in backend/. Do not edit." },
  });
  return result.outputFiles[0].text;
}

if (import.meta.main) writeFileSync(GAME_SCRIPT, await gameScript());
