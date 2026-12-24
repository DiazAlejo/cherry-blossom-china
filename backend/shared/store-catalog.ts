// Shelf ids and prices from hub.html (store), matching GOODS_LIST, PRICE, COLORWAYS, VESTS and SWORDS there.
export type StoreKind = 'blaster_consumable' | 'character_consumable' | 'blaster' | 'blaster_part' | 'vest' | 'helmet' | 'sword';

export type StoreItem = { id: string; kind: StoreKind; name: string; price: number };

/** Prices painted on signs in the hub store. */
export const HUB_PRICES = {
  sight: 9,
  rail: 4,
  foregrip: 5,
  barrel: 8,
  handguard: 7,
  grip: 5,
  stock: 8,
  receiver: 14,
  bolt: 6,
  magazine: 4,
  blaster: 48,
  vest: 18,
  helmet: 15,
  sword: 30,
  darts: 3,
} as const;

const BLASTER_COLORWAYS = ['Carbon', 'Arctic', 'Sakura', 'Lantern', 'Heron', 'Moss', 'Midnight', 'Volt'] as const;
const BLASTER_PARTS = ['sight', 'rail', 'foregrip', 'barrel', 'handguard', 'grip', 'stock', 'receiver', 'bolt', 'magazine'] as const;

/** Dart box shelf ids in hub.html: darts0 … darts7. */
export const DART_BOX_IDS = [
  'darts0',
  'darts1',
  'darts2',
  'darts3',
  'darts4',
  'darts5',
  'darts6',
  'darts7',
] as const;

/** Other blaster-side consumables from GOODS_LIST on the store shelves. */
export const BLASTER_CONSUMABLE_IDS = [
  ...DART_BOX_IDS,
  'mag12',
  'mag18',
  'spring',
  'cell',
  'lube',
  'rings',
  'clean',
] as const;

/** Food, drink and character care goods from GOODS_LIST. */
export const CHARACTER_CONSUMABLE_IDS = [
  'energy',
  'soda',
  'water',
  'tea',
  'peach',
  'hydro',
  'bar',
  'chips',
  'nori',
  'noodle',
  'candy',
  'rice',
  'aid',
  'wrap',
  'knee',
  'glove',
  'paint',
] as const;

const VEST_NAMES = ['Blue', 'Orange', 'Teal', 'Yellow', 'Arctic', 'Sakura', 'Midnight', 'Volt'] as const;
const SWORD_NAMES = ['Carbon', 'Arctic', 'Sakura', 'Lantern', 'Heron', 'Moss', 'Midnight', 'Volt'] as const;

const DART_BOX_NAMES = ['Classic', 'Frost', 'Petal', 'Ember', 'Lagoon', 'Reed', 'Ivory', 'Lime'] as const;

const GOODS_NAMES: Record<string, string> = {
  mag12: '12 MAG',
  mag18: '18 MAG',
  spring: 'SPRING',
  cell: '2S PACK',
  lube: 'SILICONE LUBE',
  rings: 'O-RINGS',
  clean: 'CLEAN KIT',
  energy: 'RUSH ENERGY',
  soda: 'BLOSSOM SODA',
  water: 'LAKE WATER',
  tea: 'GREEN TEA',
  peach: 'PEACH TEA',
  hydro: 'HYDRO + SALT',
  bar: 'OAT BAR',
  chips: 'SEA SALT CHIPS',
  nori: 'NORI CHIPS',
  noodle: 'HOT NOODLES',
  candy: 'BLOSSOM GUMMIES',
  rice: 'RICE BALL',
  aid: 'FIRST AID',
  wrap: 'BANDAGE',
  knee: 'KNEE PADS',
  glove: 'GRIP GLOVES',
  paint: 'FACE PAINT',
};

/** Convenience prices for shelf goods that only show product art, not a price tag, in the hub view. */
const SHELF_GOOD_PRICE = 4;
const DRINK_PRICE = 3;
const SNACK_PRICE = 4;

function goodsPrice(id: string): number {
  if (id.startsWith('darts')) return HUB_PRICES.darts;
  if (id === 'mag12' || id === 'mag18') return HUB_PRICES.magazine;
  if (['water', 'tea', 'peach', 'hydro', 'soda', 'energy'].includes(id)) return DRINK_PRICE;
  if (['chips', 'nori', 'noodle', 'candy', 'bar', 'rice'].includes(id)) return SNACK_PRICE;
  return SHELF_GOOD_PRICE;
}

function buildCatalog(): StoreItem[] {
  const items: StoreItem[] = [];
  for (let i = 0; i < DART_BOX_IDS.length; i++) {
    items.push({ id: DART_BOX_IDS[i], kind: 'blaster_consumable', name: `${DART_BOX_NAMES[i]} darts`, price: HUB_PRICES.darts });
  }
  for (const id of BLASTER_CONSUMABLE_IDS) {
    if (id.startsWith('darts')) continue;
    items.push({ id, kind: 'blaster_consumable', name: GOODS_NAMES[id] ?? id, price: goodsPrice(id) });
  }
  for (const id of CHARACTER_CONSUMABLE_IDS) {
    items.push({ id, kind: 'character_consumable', name: GOODS_NAMES[id] ?? id, price: goodsPrice(id) });
  }
  for (const way of BLASTER_COLORWAYS) {
    const slug = way.toLowerCase();
    items.push({ id: `blaster:${slug}`, kind: 'blaster', name: `${way} blaster`, price: HUB_PRICES.blaster });
    for (const part of BLASTER_PARTS) {
      items.push({
        id: `part:${slug}:${part}`,
        kind: 'blaster_part',
        name: `${way} ${part}`,
        price: HUB_PRICES[part],
      });
    }
  }
  for (const vest of VEST_NAMES) {
    const slug = vest.toLowerCase();
    items.push({ id: `vest:${slug}`, kind: 'vest', name: `${vest} vest`, price: HUB_PRICES.vest });
    items.push({ id: `helmet:${slug}`, kind: 'helmet', name: `${vest} helmet`, price: HUB_PRICES.helmet });
  }
  for (const sword of SWORD_NAMES) {
    items.push({ id: `sword:${sword.toLowerCase()}`, kind: 'sword', name: `${sword} sword`, price: HUB_PRICES.sword });
  }
  return items;
}

export const STORE_CATALOG: readonly StoreItem[] = Object.freeze(buildCatalog());
export const STORE_BY_ID: ReadonlyMap<string, StoreItem> = new Map(STORE_CATALOG.map((item) => [item.id, item]));

export const isConsumableKind = (kind: StoreKind) => kind === 'blaster_consumable' || kind === 'character_consumable';
