import { getCurrencyFactor, roundCurrencyNominal } from './jobs';

export type ShopItemId = 'minuman_segar' | 'makanan_ringan' | 'makanan_berat';

export interface ShopItemDefinition {
  id: ShopItemId;
  name: string;
  emoji: string;
  description: string;
  /** Harga dasar dalam patokan BND, dikonversi memakai kurs CURRENCY_FACTORS game. */
  basePriceBnd: number;
  energyGain: number;
  healthGain: number;
  /** Tambahan Sosial agar rata-rata Mood = (E+H+S)/3 ikut naik sesuai label Mood item. */
  socialGain: number;
  /** Nilai tampilan bonus Mood untuk pemain. */
  moodGainLabel?: number;
  effectSummary: string;
}

export type PlayerInventory = Partial<Record<ShopItemId, number>>;

export const SHOP_ITEMS: ShopItemDefinition[] = [
  {
    id: 'minuman_segar',
    name: 'Minuman Segar',
    emoji: '🥤',
    description: 'Segar diminum untuk memulihkan tenaga cepat.',
    basePriceBnd: 5,
    energyGain: 20,
    healthGain: 0,
    socialGain: 0,
    effectSummary: 'Energi +20',
  },
  {
    id: 'makanan_ringan',
    name: 'Makanan Ringan',
    emoji: '🥐',
    description: 'Camilan praktis penambah energi dan kebugaran.',
    basePriceBnd: 12,
    energyGain: 35,
    healthGain: 5,
    socialGain: 0,
    effectSummary: 'Energi +35, Kesehatan +5',
  },
  {
    id: 'makanan_berat',
    name: 'Makanan Berat',
    emoji: '🍱',
    description: 'Hidangan lengkap untuk tenaga penuh dan suasana hati baik.',
    basePriceBnd: 25,
    energyGain: 60,
    healthGain: 10,
    socialGain: 15,
    moodGainLabel: 5,
    effectSummary: 'Energi +60, Kesehatan +10, Mood +5',
  },
];

export const SHOP_ITEM_BY_ID: Record<ShopItemId, ShopItemDefinition> = {
  minuman_segar: SHOP_ITEMS[0],
  makanan_ringan: SHOP_ITEMS[1],
  makanan_berat: SHOP_ITEMS[2],
};

export const VALID_SHOP_ITEM_IDS: ShopItemId[] = SHOP_ITEMS.map((item) => item.id);

export const MAX_ITEM_STACK = 9999;

export function isShopItemId(value: string): value is ShopItemId {
  return value === 'minuman_segar' || value === 'makanan_ringan' || value === 'makanan_berat';
}

export function getShopItemPriceLocal(itemId: ShopItemId, currencyCode: string): number {
  const def = SHOP_ITEM_BY_ID[itemId];
  const factor = getCurrencyFactor(currencyCode || 'USD');
  return Math.max(1, roundCurrencyNominal(def.basePriceBnd * factor));
}

export function sanitizeInventory(raw: unknown): PlayerInventory {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const cleaned: PlayerInventory = {};
  for (const id of VALID_SHOP_ITEM_IDS) {
    const val = source[id];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      cleaned[id] = Math.min(MAX_ITEM_STACK, Math.floor(val));
    }
  }
  return cleaned;
}

export function getTotalInventoryCount(inventory: PlayerInventory | null | undefined): number {
  if (!inventory) return 0;
  let total = 0;
  for (const id of VALID_SHOP_ITEM_IDS) {
    const qty = inventory[id] ?? 0;
    if (Number.isFinite(qty) && qty > 0) {
      total += Math.floor(qty);
    }
  }
  return total;
}
