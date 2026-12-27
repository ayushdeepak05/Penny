export type CurrencyCode =
  | 'INR'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'JPY'
  | 'AED'
  | 'SGD'
  | 'AUD'
  | 'CAD';

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  symbol: string;
  locale: string;
  decimals: number;
  smallestUnit: number;
  word: string;
  coinPresets: number[];
  defaultTarget: number;
  minTarget: number;
  minContribution: number;
  moodChillMaxDaily: number;
  moodFocusedMaxDaily: number;
  presetTargets: {
    trip: number;
    phone: number;
    concert: number;
    gift: number;
    custom: number;
  };
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    locale: 'en-IN',
    decimals: 0,
    smallestUnit: 1,
    word: 'rupee',
    coinPresets: [500, 1000, 5000],
    defaultTarget: 35000,
    minTarget: 100,
    minContribution: 1,
    moodChillMaxDaily: 150,
    moodFocusedMaxDaily: 450,
    presetTargets: { trip: 35000, phone: 60000, concert: 15000, gift: 10000, custom: 25000 },
  },
  {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    locale: 'en-US',
    decimals: 2,
    smallestUnit: 0.01,
    word: 'dollar',
    coinPresets: [25, 50, 100],
    defaultTarget: 1200,
    minTarget: 10,
    minContribution: 0.01,
    moodChillMaxDaily: 10,
    moodFocusedMaxDaily: 30,
    presetTargets: { trip: 1200, phone: 999, concert: 350, gift: 200, custom: 500 },
  },
  {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    locale: 'en-IE',
    decimals: 2,
    smallestUnit: 0.01,
    word: 'euro',
    coinPresets: [20, 50, 100],
    defaultTarget: 1000,
    minTarget: 10,
    minContribution: 0.01,
    moodChillMaxDaily: 10,
    moodFocusedMaxDaily: 28,
    presetTargets: { trip: 1000, phone: 899, concert: 300, gift: 180, custom: 500 },
  },
  {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    locale: 'en-GB',
    decimals: 2,
    smallestUnit: 0.01,
    word: 'pound',
    coinPresets: [20, 50, 100],
    defaultTarget: 900,
    minTarget: 10,
    minContribution: 0.01,
    moodChillMaxDaily: 8,
    moodFocusedMaxDaily: 25,
    presetTargets: { trip: 900, phone: 799, concert: 250, gift: 150, custom: 400 },
  },
  {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    locale: 'ja-JP',
    decimals: 0,
    smallestUnit: 1,
    word: 'yen',
    coinPresets: [1000, 5000, 10000],
    defaultTarget: 150000,
    minTarget: 500,
    minContribution: 1,
    moodChillMaxDaily: 1200,
    moodFocusedMaxDaily: 3500,
    presetTargets: { trip: 150000, phone: 120000, concert: 45000, gift: 25000, custom: 80000 },
  },
  {
    code: 'AED',
    name: 'UAE Dirham',
    symbol: 'AED',
    locale: 'en-AE',
    decimals: 2,
    smallestUnit: 0.01,
    word: 'dirham',
    coinPresets: [50, 100, 500],
    defaultTarget: 4000,
    minTarget: 20,
    minContribution: 0.01,
    moodChillMaxDaily: 35,
    moodFocusedMaxDaily: 100,
    presetTargets: { trip: 4000, phone: 3600, concert: 1200, gift: 600, custom: 2000 },
  },
  {
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    locale: 'en-SG',
    decimals: 2,
    smallestUnit: 0.01,
    word: 'singapore dollar',
    coinPresets: [25, 50, 100],
    defaultTarget: 1500,
    minTarget: 10,
    minContribution: 0.01,
    moodChillMaxDaily: 12,
    moodFocusedMaxDaily: 35,
    presetTargets: { trip: 1500, phone: 1299, concert: 400, gift: 250, custom: 700 },
  },
  {
    code: 'AUD',
    name: 'Australian Dollar',
    symbol: 'A$',
    locale: 'en-AU',
    decimals: 2,
    smallestUnit: 0.01,
    word: 'australian dollar',
    coinPresets: [25, 50, 100],
    defaultTarget: 1800,
    minTarget: 10,
    minContribution: 0.01,
    moodChillMaxDaily: 15,
    moodFocusedMaxDaily: 40,
    presetTargets: { trip: 1800, phone: 1499, concert: 450, gift: 280, custom: 800 },
  },
  {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'C$',
    locale: 'en-CA',
    decimals: 2,
    smallestUnit: 0.01,
    word: 'canadian dollar',
    coinPresets: [25, 50, 100],
    defaultTarget: 1600,
    minTarget: 10,
    minContribution: 0.01,
    moodChillMaxDaily: 12,
    moodFocusedMaxDaily: 38,
    presetTargets: { trip: 1600, phone: 1399, concert: 420, gift: 250, custom: 750 },
  },
];

export const CURRENCY_CODES: CurrencyCode[] = SUPPORTED_CURRENCIES.map((c) => c.code);

export function getCurrencyConfig(code?: string | null): CurrencyConfig {
  const upper = (code || 'INR').toUpperCase();
  return SUPPORTED_CURRENCIES.find((c) => c.code === upper) ?? SUPPORTED_CURRENCIES[0];
}

export function isValidCurrencyCode(code: string): code is CurrencyCode {
  return SUPPORTED_CURRENCIES.some((c) => c.code === code.toUpperCase());
}

/**
 * Rounds an amount UP to the currency's smallest unit (1 for INR/JPY, 0.01 for USD/EUR/etc.).
 * Guards against IEEE-754 float artifacts (e.g. 125.00000000000001 -> 125).
 */
export function ceilToCurrencyUnit(value: number, currency: CurrencyCode = 'INR'): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const cfg = getCurrencyConfig(currency);
  const factor = Math.pow(10, cfg.decimals);
  return Math.ceil(value * factor - 1e-9) / factor;
}

export function roundToCurrencyUnit(value: number, currency: CurrencyCode = 'INR'): number {
  if (!Number.isFinite(value)) return 0;
  const cfg = getCurrencyConfig(currency);
  const factor = Math.pow(10, cfg.decimals);
  return Math.round(value * factor) / factor;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode = 'INR',
  options?: { compact?: boolean; forceDecimals?: boolean },
): string {
  const cfg = getCurrencyConfig(currency);
  const safe = Number.isFinite(amount) ? roundToCurrencyUnit(amount, cfg.code) : 0;
  const hasFraction = Math.abs(safe % 1) > 0.001;

  if (options?.compact) {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.code,
      notation: 'compact',
      maximumFractionDigits: Math.abs(safe) >= 1000 ? 1 : cfg.decimals,
    }).format(safe);
  }

  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    minimumFractionDigits: options?.forceDecimals ? cfg.decimals : hasFraction ? cfg.decimals : 0,
    maximumFractionDigits: cfg.decimals,
  }).format(safe);
}

export function formatCurrencyAmountCompact(amount: number, currency: CurrencyCode = 'INR'): string {
  return formatMoney(amount, currency, { compact: true });
}
