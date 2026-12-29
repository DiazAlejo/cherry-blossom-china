// Intent: CHB2-66 and the hub's 15–30 second online bot-fill rule; private games do not fill unused pads to 3v3.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newParty, pruneParty, startingSlots, updateParty } from '../server/private-party.ts';

const left = { playerId: 'fox', name: 'Lantern Fox' }, right = { playerId: 'heron', name: 'Stone Heron' };
const look = { kind: 'look' } as const;
const ready = (lineup: string) => ({ kind: 'ready', ready: true, lineup } as const);

test('a lone ready player gets one opponent, not five bots, after the online wait', () => {
  const party = newParty();
  updateParty(party, left, 2, look, 0);
  updateParty(party, left, 2, ready(party.lineup), 0);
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

// Intent: the hub spec requires a fresh ready action after a private lineup changes.
test('a late Ready for the old bot count cannot approve a new lineup', () => {
  const party = newParty();
  updateParty(party, left, 2, look, 0);
  updateParty(party, right, 3, look, 1);
  const old = ready(party.lineup);
  updateParty(party, left, 2, old, 2);
  updateParty(party, right, 3, { kind: 'bots', team: 0, count: 1 }, 3);
  updateParty(party, left, 2, old, 4);
  updateParty(party, right, 3, ready(party.lineup), 5);
  assert.equal(startingSlots(party, 5), null);
  updateParty(party, left, 2, ready(party.lineup), 6);
  assert.deepEqual(startingSlots(party, 6), [null, 'heron', undefined, undefined, 'fox', undefined]);
});
