// Intent: signed-in players can see coins and inventory and buy hub store blaster and character consumables.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import {
  BLASTER_CONSUMABLE_IDS,
  CHARACTER_CONSUMABLE_IDS,
  DART_BOX_IDS,
  HUB_PRICES,
  STORE_BY_ID,
} from '../shared/store-catalog.ts';
import { call, signIn } from '../tools/client.ts';
import { startServer } from './server.ts';

type Me = { playerId: string; coins?: number; inventory?: { itemId: string; quantity: number }[] };
type Purchase = { coins: number; itemId: string; quantity: number; owned: number };

let server: Awaited<ReturnType<typeof startServer>>;
let signInCount = 0;
const account = (name: string) =>
  signIn(server.url, name, server.key, { 'CF-Connecting-IP': `10.1.${++signInCount >> 8}.${signInCount & 255}` });

before(async () => {
  server = await startServer();
});
after(async () => {
  await server.stop();
});

describe('hub store purchases', () => {
  test('the catalog lists every blaster and character consumable shelf id from hub.html', () => {
    for (const id of BLASTER_CONSUMABLE_IDS) assert.ok(STORE_BY_ID.has(id), id);
    for (const id of CHARACTER_CONSUMABLE_IDS) assert.ok(STORE_BY_ID.has(id), id);
    assert.equal(STORE_BY_ID.get('darts0')?.price, HUB_PRICES.darts);
    assert.equal(STORE_BY_ID.get('noodle')?.kind, 'character_consumable');
    assert.equal(STORE_BY_ID.get('spring')?.kind, 'blaster_consumable');
  });

  test('an account starts with coins and an empty inventory on /api/me', async () => {
    const player = await account('shopper');
    const me = (await call<Me>(server.url, 'GET', '/api/me', undefined, player.token)).data;
    assert.equal(me.coins, 100);
    assert.deepEqual(me.inventory, []);
  });

  test('a guest cannot open the store or buy', async () => {
    const guest = (await call(server.url, 'POST', '/api/guest', { name: 'tourist' })).data as { token: string };
    assert.equal((await call(server.url, 'GET', '/api/store/catalog', undefined, guest.token)).status, 403);
    assert.equal((await call(server.url, 'POST', '/api/store/purchase', { itemId: DART_BOX_IDS[0] }, guest.token)).status, 403);
  });

  test('buying a blaster consumable spends coins and stacks inventory', async () => {
    const player = await account('dart-buyer');
    const itemId = DART_BOX_IDS[2];
    const price = HUB_PRICES.darts;
    const first = (await call<Purchase>(server.url, 'POST', '/api/store/purchase', { itemId }, player.token)).data;
    assert.equal(first.coins, 100 - price);
    assert.equal(first.owned, 1);
    const second = (await call<Purchase>(server.url, 'POST', '/api/store/purchase', { itemId, quantity: 2 }, player.token)).data;
    assert.equal(second.coins, 100 - price * 3);
    assert.equal(second.owned, 3);
    const me = (await call<Me>(server.url, 'GET', '/api/me', undefined, player.token)).data;
    assert.deepEqual(me.inventory, [{ itemId, quantity: 3 }]);
  });

  test('buying a character consumable works and unknown or unaffordable buys are refused', async () => {
    const player = await account('snacks');
    const itemId = 'noodle';
    const ok = await call<Purchase>(server.url, 'POST', '/api/store/purchase', { itemId }, player.token);
    assert.equal(ok.status, 200);
    assert.ok(STORE_BY_ID.get(itemId));
    assert.equal((await call(server.url, 'POST', '/api/store/purchase', { itemId: 'not-a-shelf' }, player.token)).status, 404);
    const poor = await account('poor');
    await call(server.url, 'POST', '/api/store/purchase', { itemId: 'blaster:carbon' }, poor.token);
    await call(server.url, 'POST', '/api/store/purchase', { itemId: 'blaster:arctic' }, poor.token);
    assert.equal((await call(server.url, 'POST', '/api/store/purchase', { itemId: 'blaster:sakura' }, poor.token)).status, 402);
  });
});
