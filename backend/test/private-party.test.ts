// Intent: CHB2-66 and the hub's 15–30 second online bot-fill rule; private games do not fill unused pads to 3v3.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newParty, pruneParty, startingSlots, updateParty } from '../server/private-party.ts';

const left = { playerId: 'fox', name: 'Lantern Fox' }, right = { playerId: 'heron', name: 'Stone Heron' };
const look = { kind: 'look' } as const, ready = { kind: 'ready', ready: true } as const;

test('a lone ready player gets one opponent, not five bots, after the online wait', () => {
  const party = newParty();
  updateParty(party, left, 2, look, 0);
  updateParty(party, left, 2, ready, 0);
  assert.equal(startingSlots(party, 0), null);
  for (const now of [8_000, 16_000, 19_999, 20_000]) {
    pruneParty(party, now, { fox: 2 });
    updateParty(party, left, 2, look, now);
    assert.deepEqual(startingSlots(party, now), now === 20_000 ? [undefined, null, undefined, undefined, 'fox', undefined] : null);
  }
});

test('occupied pads cannot be taken, and a claim that stops polling does not hold a pad', () => {
  const party = newParty();
  updateParty(party, left, 2, look, 0);
  assert.equal(updateParty(party, right, 2, look, 9_999), null);
  pruneParty(party, 10_000, { fox: 2, heron: 2 });
  assert.equal(updateParty(party, right, 2, look, 10_000)?.playerId, 'heron');
});
