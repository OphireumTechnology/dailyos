export interface CurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  minorUnits: number;
  defaultLocale: string;
}

export const SUPPORTED_CURRENCIES: Record<string, CurrencyMeta> = {
  PHP: { code: 'PHP', symbol: '₱', name: 'Philippine Peso', minorUnits: 2, defaultLocale: 'en-PH' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', minorUnits: 2, defaultLocale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', minorUnits: 2, defaultLocale: 'de-DE' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', minorUnits: 2, defaultLocale: 'en-GB' },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', minorUnits: 2, defaultLocale: 'en-SG' },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', minorUnits: 0, defaultLocale: 'ja-JP' },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', minorUnits: 2, defaultLocale: 'en-AU' },
  CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', minorUnits: 2, defaultLocale: 'en-CA' },
};

export const MAX_SAFE_MINOR_AMOUNT = 900_000_000_000_000; // Well within Number.MAX_SAFE_INTEGER

export function getMinorUnitFactor(currency: string): number {
  const meta = SUPPORTED_CURRENCIES[currency.toUpperCase()] ?? SUPPORTED_CURRENCIES.PHP;
  return Math.pow(10, meta.minorUnits);
}

/**
 * Convert major currency string or number to integer minor units safely without float drift.
 * Example: "150.25" in PHP -> 15025 centavos.
 */
export function toMinorUnits(value: string | number, currency = 'PHP'): number {
  const meta = SUPPORTED_CURRENCIES[currency.toUpperCase()] ?? SUPPORTED_CURRENCIES.PHP;
  const decimals = meta.minorUnits;

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Invalid monetary amount.');
    }
    const factor = Math.pow(10, decimals);
    const result = Math.round(value * factor);
    if (!Number.isSafeInteger(result) || Math.abs(result) > MAX_SAFE_MINOR_AMOUNT) {
      throw new Error('Monetary amount exceeds safe integer range.');
    }
    return result;
  }

  const cleaned = value.replace(/[,\s₱$€£¥]/g, '').replace(/^(PHP|USD|EUR|GBP|SGD|JPY|AUD|CAD)/i, '').trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error('Enter a valid numeric amount.');
  }

  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [wholePart, fracPart = ''] = unsigned.split('.');

  const paddedFrac = decimals > 0 ? fracPart.padEnd(decimals, '0').slice(0, decimals) : '';
  const combined = decimals > 0 ? `${wholePart}${paddedFrac}` : wholePart;
  let minor = parseInt(combined, 10);

  // Round half up if extra fractional digits exist
  if (fracPart.length > decimals) {
    const nextDigit = parseInt(fracPart[decimals], 10);
    if (nextDigit >= 5) {
      minor += 1;
    }
  }

  const signed = isNegative ? -minor : minor;
  if (!Number.isSafeInteger(signed) || Math.abs(signed) > MAX_SAFE_MINOR_AMOUNT) {
    throw new Error('Monetary amount exceeds safe integer range.');
  }
  return signed;
}

export function fromMinorUnits(amountMinor: number, currency = 'PHP'): number {
  const factor = getMinorUnitFactor(currency);
  return amountMinor / factor;
}

export function assertSafeMinorAmount(amountMinor: number): number {
  if (!Number.isSafeInteger(amountMinor) || Math.abs(amountMinor) > MAX_SAFE_MINOR_AMOUNT) {
    throw new Error('Amount must be a safe integer in minor units.');
  }
  return amountMinor;
}

export function formatMoney(
  amountMinor: number,
  currency = 'PHP',
  locale = 'en-PH',
  options?: { privacyMode?: boolean; showSign?: boolean; asciiPrefix?: boolean }
): string {
  if (options?.privacyMode) {
    const meta = SUPPORTED_CURRENCIES[currency.toUpperCase()] ?? SUPPORTED_CURRENCIES.PHP;
    return `${options?.asciiPrefix ? `${meta.code} ` : meta.symbol}••••••`;
  }

  const meta = SUPPORTED_CURRENCIES[currency.toUpperCase()] ?? SUPPORTED_CURRENCIES.PHP;
  const major = fromMinorUnits(amountMinor, meta.code);
  const absMajor = Math.abs(major);

  if (options?.asciiPrefix) {
    const formattedNumber = new Intl.NumberFormat(locale || meta.defaultLocale, {
      minimumFractionDigits: meta.minorUnits,
      maximumFractionDigits: meta.minorUnits,
    }).format(absMajor);
    const sign = amountMinor < 0 ? '-' : options?.showSign && amountMinor > 0 ? '+' : '';
    return `${sign}${meta.code} ${formattedNumber}`;
  }

  try {
    const formatted = new Intl.NumberFormat(locale || meta.defaultLocale, {
      style: 'currency',
      currency: meta.code,
      minimumFractionDigits: meta.minorUnits,
      maximumFractionDigits: meta.minorUnits,
    }).format(absMajor);

    if (amountMinor < 0) return `-${formatted}`;
    if (options?.showSign && amountMinor > 0) return `+${formatted}`;
    return formatted;
  } catch {
    const sign = amountMinor < 0 ? '-' : options?.showSign && amountMinor > 0 ? '+' : '';
    return `${sign}${meta.symbol}${absMajor.toFixed(meta.minorUnits)}`;
  }
}

export function formatInputAmount(amountMinor: number, currency = 'PHP'): string {
  const meta = SUPPORTED_CURRENCIES[currency.toUpperCase()] ?? SUPPORTED_CURRENCIES.PHP;
  return fromMinorUnits(amountMinor, meta.code).toFixed(meta.minorUnits);
}
