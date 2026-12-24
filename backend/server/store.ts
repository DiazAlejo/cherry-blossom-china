import { STORE_BY_ID, STORE_CATALOG, type StoreItem } from '../shared/store-catalog.ts';
import type { Env } from './env.ts';

export type InventoryRow = { itemId: string; quantity: number };
export type Wallet = { coins: number; inventory: InventoryRow[] };

export async function walletFor(playerId: string, env: Env): Promise<Wallet> {
  const row = await env.DB.prepare('SELECT coins FROM players WHERE id = ?').bind(playerId).first<{ coins: number }>();
  const coins = row?.coins ?? 0;
  const { results } = await env.DB.prepare(
    'SELECT item_id as itemId, quantity FROM inventory WHERE player_id = ? ORDER BY item_id',
  )
    .bind(playerId)
    .all<InventoryRow>();
  return { coins, inventory: results ?? [] };
}

export function catalog(): readonly StoreItem[] {
  return STORE_CATALOG;
}

export type PurchaseResult = { coins: number; itemId: string; quantity: number; owned: number };

export async function purchase(playerId: string, itemId: string, quantity: number, env: Env): Promise<PurchaseResult | 'unknown_item' | 'bad_quantity' | 'insufficient'> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return 'bad_quantity';
  const item = STORE_BY_ID.get(itemId);
  if (!item) return 'unknown_item';
  const cost = item.price * quantity;
  const now = await env.DB.prepare('SELECT coins FROM players WHERE id = ?').bind(playerId).first<{ coins: number }>();
  if (!now || now.coins < cost) return 'insufficient';
  const debit = await env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ? AND coins >= ?').bind(cost, playerId, cost).run();
  if (!debit.meta.changes) return 'insufficient';
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO items (id, kind, name) VALUES (?, ?, ?)').bind(itemId, item.kind, item.name),
    env.DB.prepare(
      `INSERT INTO inventory (player_id, item_id, quantity) VALUES (?, ?, ?)
       ON CONFLICT(player_id, item_id) DO UPDATE SET quantity = quantity + excluded.quantity`,
    ).bind(playerId, itemId, quantity),
  ]);
  const after = await walletFor(playerId, env);
  const owned = after.inventory.find((row) => row.itemId === itemId)?.quantity ?? quantity;
  return { coins: after.coins, itemId, quantity, owned };
}
