// Intent: the ask that the game page's netcode be generated from backend/shared, and that the check fail when the
// committed script is out of date.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GAME_SCRIPT, gameScript } from '../tools/game-script.ts';

test('the game’s netcode script is the one backend/shared builds now', async () => {
  assert.ok(readFileSync(GAME_SCRIPT, 'utf8') === (await gameScript()), 'game/net-shared.js is out of date: run `npm run build:game` in backend/ and commit it');
});
