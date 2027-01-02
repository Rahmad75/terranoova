export type ProsperityTier = 1 | 2 | 3 | 4 | 5;

export interface ProsperityTierMeta {
  tier: ProsperityTier;
  label: string;
  wageIndex: number;
  priceIndex: number;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  description: string;
}

export const PROSPERITY_TIERS: Record<ProsperityTier, ProsperityTierMeta> = {
  1: {
    tier: 1,
    label: 'Sangat makmur',
    wageIndex: 2.2,
    priceIndex: 1.8,
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-800',
    badgeBorder: 'border-emerald-200',
    description: 'Gaji sangat tinggi, biaya hidup tinggi.',
  },
  2: {
    tier: 2,
    label: 'Makmur',
    wageIndex: 1.6,
    priceIndex: 1.4,
    badgeBg: 'bg-teal-50',
    badgeText: 'text-teal-800',
    badgeBorder: 'border-teal-200',
    description: 'Gaji tinggi, biaya hidup cukup tinggi.',
  },
  3: {
    tier: 3,
    label: 'Menengah',
    wageIndex: 1.0,
    priceIndex: 1.0,
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-800',
    badgeBorder: 'border-sky-200',
    description: 'Patokan standar gaji dan harga dunia.',
  },
  4: {
    tier: 4,
    label: 'Berkembang',
    wageIndex: 0.7,
    priceIndex: 0.75,
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-200',
    description: 'Gaji lebih rendah, biaya hidup lebih ringan.',
  },
  5: {
    tier: 5,
    label: 'Berpenghasilan rendah',
    wageIndex: 0.5,
    priceIndex: 0.55,
    badgeBg: 'bg-orange-50',
    badgeText: 'text-orange-800',
    badgeBorder: 'border-orange-200',
    description: 'Gaji terendah, biaya hidup paling murah.',
  },
};

/**
 * Pemetaan 195 negara PBB ke 5 tingkat kemakmuran berdasarkan kekayaan/pendapatan per kapita dunia nyata.
 * Brunei (BN) = Tingkat 1, Indonesia (ID) = Tingkat 3.
 */
const TIER_1_COUNTRIES = [
  // Asia & Timur Tengah
  'BN', 'SG', 'QA', 'AE', 'KW',
  // Eropa
  'LU', 'CH', 'NO', 'IE', 'IS', 'DK', 'NL', 'SE', 'AT', 'FI', 'DE', 'BE', 'LI', 'MC', 'SM', 'VA', 'GB', 'FR', 'AD',
  // Amerika & Oseania
  'US', 'CA', 'AU', 'NZ',
] as const;

const TIER_2_COUNTRIES = [
  // Asia & Timur Tengah
  'JP', 'KR', 'IL', 'BH', 'SA', 'OM', 'CY',
  // Eropa
  'IT', 'ES', 'PT', 'MT', 'SI', 'CZ', 'EE', 'LT', 'LV', 'SK', 'PL', 'HU', 'HR', 'GR',
  // Amerika, Afrika & Oseania
  'BS', 'BB', 'KN', 'AG', 'CL', 'UY', 'TT', 'SC', 'PW',
] as const;

const TIER_3_COUNTRIES = [
  // Asia & Timur Tengah
  'ID', 'MY', 'TH', 'CN', 'TR', 'KZ', 'AZ', 'AM', 'GE', 'MV', 'TM', 'MN', 'JO', 'LB', 'IQ', 'IR',
  // Eropa
  'RO', 'BG', 'RS', 'ME', 'MK', 'AL', 'BA', 'BY', 'RU',
  // Amerika
  'BR', 'MX', 'AR', 'CO', 'CR', 'PA', 'PE', 'DO', 'EC', 'JM', 'BZ', 'GD', 'LC', 'VC', 'DM', 'GY', 'SR',
  // Afrika
  'MU', 'BW', 'ZA', 'NA', 'GA', 'GQ', 'LY', 'DZ', 'MA', 'TN',
  // Oseania
  'FJ', 'NR', 'WS', 'TO', 'TV',
] as const;

const TIER_4_COUNTRIES = [
  // Asia & Timur Tengah
  'BD', 'IN', 'VN', 'PH', 'KH', 'LA', 'MM', 'NP', 'BT', 'LK', 'PK', 'UZ', 'KG', 'TJ', 'TL', 'PS',
  // Eropa
  'MD', 'UA',
  // Amerika
  'BO', 'PY', 'GT', 'HN', 'SV', 'NI', 'VE', 'CU',
  // Afrika
  'EG', 'NG', 'GH', 'KE', 'TZ', 'UG', 'SN', 'CI', 'CM', 'CG', 'AO', 'ZM', 'ZW', 'SZ', 'LS', 'CV', 'MR', 'ST', 'DJ', 'KM',
  // Oseania
  'PG', 'SB', 'VU', 'KI', 'FM', 'MH',
] as const;

const TIER_5_COUNTRIES = [
  // Asia & Timur Tengah
  'AF', 'YE', 'SY', 'KP',
  // Amerika
  'HT',
  // Afrika
  'SO', 'SS', 'SD', 'ER', 'ET', 'BI', 'RW', 'CD', 'CF', 'TD', 'NE', 'ML', 'BF', 'GM', 'GN', 'GW', 'SL', 'LR', 'TG', 'BJ', 'MW', 'MZ', 'MG',
] as const;

export const COUNTRY_PROSPERITY_TIER: Record<string, ProsperityTier> = (() => {
  const map: Record<string, ProsperityTier> = {};
  for (const code of TIER_1_COUNTRIES) map[code] = 1;
  for (const code of TIER_2_COUNTRIES) map[code] = 2;
  for (const code of TIER_3_COUNTRIES) map[code] = 3;
  for (const code of TIER_4_COUNTRIES) map[code] = 4;
  for (const code of TIER_5_COUNTRIES) map[code] = 5;
  return map;
})();

export function getCountryProsperityTier(countryCode: string | null | undefined): ProsperityTier {
  if (!countryCode) return 3;
  const upper = countryCode.trim().toUpperCase();
  return COUNTRY_PROSPERITY_TIER[upper] ?? 3;
}

export function getCountryProsperityMeta(countryCode: string | null | undefined): ProsperityTierMeta {
  return PROSPERITY_TIERS[getCountryProsperityTier(countryCode)];
}

export function getCountryWageIndex(countryCode: string | null | undefined): number {
  return getCountryProsperityMeta(countryCode).wageIndex;
}

export function getCountryPriceIndex(countryCode: string | null | undefined): number {
  return getCountryProsperityMeta(countryCode).priceIndex;
}
