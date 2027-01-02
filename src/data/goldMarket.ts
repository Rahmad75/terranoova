import { getCurrencyFactor, roundPayNominal, roundWalletAmount } from './jobs';

/**
 * Harga emas dunia dalam USD per gram.
 * Ubah angka ini secara manual kapan saja untuk memperbarui harga tukar Gold.
 */
export const GOLD_USD_PER_GRAM = 115.02;

/** 1 Gold = 0,01 gram emas */
export const GRAMS_PER_GOLD = 0.01;

/** Harga jual Gold 5% lebih rendah daripada harga beli */
export const GOLD_SELL_DISCOUNT_PCT = 5;

export interface GoldMarketPrices {
  currencyCode: string;
  usdPerGram: number;
  usdPerGold: number;
  buyPricePerGold: number;
  sellPricePerGold: number;
}

export function getGoldPricesInCurrency(currencyCode: string): GoldMarketPrices {
  const code = (currencyCode || 'USD').toUpperCase();
  const usdPerGold = GOLD_USD_PER_GRAM * GRAMS_PER_GOLD;
  const usdFactor = getCurrencyFactor('USD');
  const targetFactor = getCurrencyFactor(code);
  const rawBuy = usdPerGold * (targetFactor / usdFactor);
  const buyPricePerGold = roundPayNominal(rawBuy, code);
  const rawSell = rawBuy * (1 - GOLD_SELL_DISCOUNT_PCT / 100);
  const sellPricePerGold = Math.min(buyPricePerGold, roundPayNominal(rawSell, code));

  return {
    currencyCode: code,
    usdPerGram: GOLD_USD_PER_GRAM,
    usdPerGold,
    buyPricePerGold,
    sellPricePerGold,
  };
}

export function calculateGoldTradeTotal(
  quantity: number,
  unitPrice: number,
  currencyCode: string,
): number {
  const safeQty = Math.max(0, Math.floor(Number.isFinite(quantity) ? quantity : 0));
  if (safeQty <= 0 || !Number.isFinite(unitPrice) || unitPrice <= 0) return 0;
  return roundWalletAmount(safeQty * unitPrice, currencyCode);
}

export function formatUsdPerGram(usdPerGram: number = GOLD_USD_PER_GRAM): string {
  const formatted = usdPerGram.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `$${formatted}/gram`;
}
