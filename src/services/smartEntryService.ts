import type { FinancialAccount, FinancialCategory, TransactionType } from '../types/database';
import { toMinorUnits } from '../utilities/currency';
import { addDaysToBusinessDate, getTodayBusinessDate } from '../utilities/dates';

export interface ParsedSmartEntry {
  id: string;
  rawSegment: string;
  type: Exclude<TransactionType, 'transfer'>;
  amountMinor: number | null; // Never invented if missing!
  categoryId: string;
  categoryName: string;
  accountId: string;
  accountName: string;
  description: string;
  merchant?: string;
  transactionDate: string;
  uncertainFields: Array<'amount' | 'category' | 'account' | 'type'>;
  confidence: 'high' | 'medium' | 'low';
}

export interface SmartEntryParseResult {
  entries: ParsedSmartEntry[];
  warnings: string[];
}

/**
 * Optional provider interface for future extensibility without requiring external AI APIs.
 */
export interface SmartEntryProvider {
  readonly id: string;
  readonly isOffline: boolean;
  parse(
    input: string,
    context: {
      accounts: FinancialAccount[];
      categories: FinancialCategory[];
      currency: string;
      timezone: string;
      defaultAccountId?: string;
      referenceDate?: string;
    }
  ): Promise<SmartEntryParseResult> | SmartEntryParseResult;
}

const INCOME_KEYWORDS = [
  'salary',
  'sahod',
  'sweldo',
  'received',
  'nakareceive',
  'naka-receive',
  'natanggap',
  'earned',
  'income',
  'freelance',
  'commission',
  'allowance',
  'bonus',
  'paid me',
  'kita',
  'client paid',
  'dividend',
];

const EXPENSE_KEYWORDS = [
  'spent',
  'bought',
  'paid',
  'nagbayad',
  'bumili',
  'gastos',
  'gumastos',
  'binili',
  'ordered',
  'bayad',
  'load',
];

const CATEGORY_DICTIONARY: Array<{ categoryName: string; kind: 'expense' | 'income'; keywords: string[] }> = [
  {
    categoryName: 'Food and Dining',
    kind: 'expense',
    keywords: ['lunch', 'dinner', 'breakfast', 'pagkain', 'merienda', 'jollibee', 'mcdonald', "mcdonald's", 'mcdo', 'restaurant', 'coffee', 'kape', 'starbucks', 'milk tea', 'snack', 'food', 'eat', 'kain', 'ulam', 'karinderia', 'carinderia', 'chowking', 'mang inasal', 'pizza', 'burger'],
  },
  {
    categoryName: 'Groceries',
    kind: 'expense',
    keywords: ['groceries', 'grocery', 'supermarket', 'palengke', 'market', 'puregold', 'sm hypermarket', 'snr', 'landers', 's&r'],
  },
  {
    categoryName: 'Transportation',
    kind: 'expense',
    keywords: ['transportation', 'transport', 'fare', 'bus', 'jeep', 'jeepney', 'taxi', 'grab', 'angkas', 'joyride', 'moveit', 'pamasahe', 'tricycle', 'mrt', 'lrt', 'commute', 'toll', 'parking'],
  },
  {
    categoryName: 'Fuel',
    kind: 'expense',
    keywords: ['fuel', 'gas', 'gasoline', 'petron', 'shell', 'caltex', 'diesel', 'krudo'],
  },
  {
    categoryName: 'Electricity',
    kind: 'expense',
    keywords: ['electricity', 'kuryente', 'electric bill', 'meralco', 'electric'],
  },
  {
    categoryName: 'Water',
    kind: 'expense',
    keywords: ['water', 'tubig', 'maynilad', 'manila water', 'water bill'],
  },
  {
    categoryName: 'Internet',
    kind: 'expense',
    keywords: ['internet', 'broadband', 'fiber', 'fibr', 'wifi', 'pldt', 'converge', 'globe fiber', 'starlink'],
  },
  {
    categoryName: 'Mobile Load',
    kind: 'expense',
    keywords: ['mobile load', 'prepaid load', 'postpaid', 'data promo', 'globe', 'smart', 'dito', 'sim load', 'load'],
  },
  {
    categoryName: 'Housing',
    kind: 'expense',
    keywords: ['rent', 'upa', 'condo', 'apartment', 'mortgage', 'association dues', 'housing'],
  },
  {
    categoryName: 'Healthcare',
    kind: 'expense',
    keywords: ['medicine', 'gamot', 'pharmacy', 'mercury drug', 'watsons', 'doctor', 'hospital', 'clinic', 'dental', 'vitamins', 'healthcare', 'checkup'],
  },
  {
    categoryName: 'Education',
    kind: 'expense',
    keywords: ['tuition', 'books', 'course', 'udemy', 'coursera', 'school', 'education', 'seminar', 'workshop'],
  },
  {
    categoryName: 'Entertainment',
    kind: 'expense',
    keywords: ['movie', 'cinema', 'netflix', 'spotify', 'youtube', 'game', 'concert', 'entertainment', 'sine'],
  },
  {
    categoryName: 'Shopping',
    kind: 'expense',
    keywords: ['shopee', 'lazada', 'clothes', 'shoes', 'shirt', 'mall', 'shopping', 'gadgets', 'keyboard', 'mouse', 'zalora'],
  },
  {
    categoryName: 'Software Subscriptions',
    kind: 'expense',
    keywords: ['software', 'subscription', 'icloud', 'github', 'figma', 'notion', 'adobe', 'chatgpt', 'hosting', 'domain', 'saas'],
  },
  {
    categoryName: 'Family Support',
    kind: 'expense',
    keywords: ['family', 'parents', 'nanay', 'tatay', 'padala', 'remittance', 'mama', 'papa', 'kapatid'],
  },
  {
    categoryName: 'Salary',
    kind: 'income',
    keywords: ['salary', 'sahod', 'sweldo', 'payroll', 'paycheck'],
  },
  {
    categoryName: 'Freelancing',
    kind: 'income',
    keywords: ['freelance', 'freelancing', 'client', 'upwork', 'project payment', 'milestone'],
  },
  {
    categoryName: 'Consulting',
    kind: 'income',
    keywords: ['consulting', 'advisory', 'retainer'],
  },
  {
    categoryName: 'Business Income',
    kind: 'income',
    keywords: ['business', 'sales', 'benta', 'kita', 'revenue'],
  },
  {
    categoryName: 'Commission',
    kind: 'income',
    keywords: ['commission', 'komisyon', 'referral'],
  },
  {
    categoryName: 'Allowance',
    kind: 'income',
    keywords: ['allowance', 'baon', 'stipend'],
  },
  {
    categoryName: 'Investment Income',
    kind: 'income',
    keywords: ['dividend', 'interest', 'investment', 'mp2', 'stocks'],
  },
];

const ACCOUNT_HINTS: Array<{ matchNames: string[]; keywords: string[] }> = [
  { matchNames: ['gcash'], keywords: ['gcash', 'g-cash'] },
  { matchNames: ['maya'], keywords: ['maya', 'paymaya'] },
  { matchNames: ['savings'], keywords: ['savings', 'ipon', 'savings account'] },
  { matchNames: ['bank', 'bank account'], keywords: ['bank', 'bpi', 'bdo', 'unionbank', 'metrobank', 'card', 'debit', 'instapay', 'pesonet'] },
  { matchNames: ['cash'], keywords: ['cash', 'wallet', 'pitaka', 'on hand'] },
];

function extractDateFromText(text: string, today: string): { date: string; explicit: boolean } {
  const lower = text.toLowerCase();
  if (/\b(yesterday|kahapon)\b/.test(lower)) {
    return { date: addDaysToBusinessDate(today, -1), explicit: true };
  }
  if (/\b(today|ngayon|kanina)\b/.test(lower)) {
    return { date: today, explicit: true };
  }
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return { date: isoMatch[1], explicit: true };
  }
  return { date: today, explicit: false };
}

function extractAmount(segment: string, currency: string): number | null {
  // Match currency-prefixed or standalone numbers, supporting commas and decimals, avoiding YYYY-MM-DD dates
  const withoutDates = segment.replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ');
  const regex = /(?:₱|php|pesos?|p\b|\$|€|£|¥)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?:\s*(?:pesos?|php|petot))?/gi;
  const matches: Array<{ raw: string; value: string }> = [];

  let m: RegExpExecArray | null;
  while ((m = regex.exec(withoutDates)) !== null) {
    const whole = m[1].replace(/,/g, '');
    const frac = m[2] ? `.${m[2]}` : '';
    if (whole) {
      matches.push({ raw: m[0], value: `${whole}${frac}` });
    }
  }

  if (matches.length === 0) return null;
  // Prefer match that includes a currency symbol or comma/decimal, otherwise first number
  const prioritized =
    matches.find((item) => /[₱$€£¥.,]|php|peso/i.test(item.raw)) ?? matches[0];

  try {
    const minor = toMinorUnits(prioritized.value, currency);
    return minor > 0 ? minor : null;
  } catch {
    return null;
  }
}

function detectType(segment: string, wholeText: string): { type: 'income' | 'expense'; explicit: boolean } {
  const lower = segment.toLowerCase();
  const fullLower = wholeText.toLowerCase();

  const hasIncomeLocal = INCOME_KEYWORDS.some((kw) => lower.includes(kw));
  const hasExpenseLocal = EXPENSE_KEYWORDS.some((kw) => lower.includes(kw));

  if (hasIncomeLocal && !hasExpenseLocal) return { type: 'income', explicit: true };
  if (hasExpenseLocal && !hasIncomeLocal) return { type: 'expense', explicit: true };

  if (INCOME_KEYWORDS.some((kw) => fullLower.includes(kw)) && !EXPENSE_KEYWORDS.some((kw) => fullLower.includes(kw))) {
    return { type: 'income', explicit: true };
  }
  if (EXPENSE_KEYWORDS.some((kw) => fullLower.includes(kw))) {
    return { type: 'expense', explicit: true };
  }
  return { type: 'expense', explicit: false };
}

function detectCategory(
  segment: string,
  type: 'income' | 'expense',
  categories: FinancialCategory[]
): { categoryId: string; categoryName: string; matched: boolean } {
  const lower = segment.toLowerCase();

  // First check exact custom/existing category names
  for (const cat of categories) {
    if (cat.archived || cat.kind !== type) continue;
    if (lower.includes(cat.name.toLowerCase())) {
      return { categoryId: cat.id, categoryName: cat.name, matched: true };
    }
  }

  // Next check English + Filipino keyword dictionary
  for (const dict of CATEGORY_DICTIONARY) {
    if (dict.kind !== type) continue;
    if (dict.keywords.some((kw) => lower.includes(kw))) {
      const cat = categories.find(
        (c) => !c.archived && c.kind === type && c.name.toLowerCase() === dict.categoryName.toLowerCase()
      );
      if (cat) {
        return { categoryId: cat.id, categoryName: cat.name, matched: true };
      }
    }
  }

  // Fallback to Other Expenses / Other Income
  const fallback =
    categories.find((c) => !c.archived && c.kind === type && c.name.toLowerCase().includes('other')) ??
    categories.find((c) => !c.archived && c.kind === type);

  return {
    categoryId: fallback?.id ?? (type === 'income' ? 'cat_inc_other' : 'cat_exp_other'),
    categoryName: fallback?.name ?? (type === 'income' ? 'Other Income' : 'Other Expenses'),
    matched: false,
  };
}

function detectAccount(
  segment: string,
  wholeText: string,
  accounts: FinancialAccount[],
  defaultAccountId?: string
): { accountId: string; accountName: string; matched: boolean } {
  const activeAccounts = [...accounts.filter((a) => !a.archived)].sort(
    (a, b) => b.name.length - a.name.length
  );
  const checkText = (txt: string) => {
    const lower = txt.toLowerCase();
    // Direct account name match (longest names first with word boundaries so "GCash" never matches "Cash")
    for (const acc of activeAccounts) {
      const escaped = acc.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
        return { accountId: acc.id, accountName: acc.name, matched: true };
      }
    }
    // Hint dictionary match
    for (const hint of ACCOUNT_HINTS) {
      if (hint.keywords.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
        const found = activeAccounts.find((a) =>
          hint.matchNames.some((mn) => a.name.toLowerCase().includes(mn))
        );
        if (found) {
          return { accountId: found.id, accountName: found.name, matched: true };
        }
      }
    }
    return null;
  };

  const localMatch = checkText(segment) ?? checkText(wholeText);
  if (localMatch) return localMatch;

  const defaultAcc =
    activeAccounts.find((a) => a.id === defaultAccountId) ??
    activeAccounts.find((a) => a.type === 'cash') ??
    activeAccounts[0];

  return {
    accountId: defaultAcc?.id ?? 'acc_cash',
    accountName: defaultAcc?.name ?? 'Cash',
    matched: false,
  };
}

function buildCleanDescription(segment: string, categoryName: string): string {
  const trimmed = segment.trim().replace(/^[.,;:\-\s]+|[.,;:\-\s]+$/g, '');
  if (!trimmed) return categoryName;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Splits multi-entry phrases cleanly: e.g.
 * "Spent 250 on lunch and 150 on transportation." -> ["Spent 250 on lunch", "150 on transportation"]
 */
function splitSegments(input: string): string[] {
  const lines = input
    .split(/\n|;/)
    .map((l) => l.trim())
    .filter(Boolean);

  const segments: string[] = [];
  for (const line of lines) {
    // Split on " and ", " at ", " tapos ", " plus ", or ", " ONLY when both sides contain a number
    const parts = line.split(/\s+(?:and|tapos|plus|at)\s+|,\s+(?=(?:₱|php|\$)?\d)/i);
    const merged: string[] = [];
    for (const part of parts) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      if (merged.length > 0 && !/\d/.test(cleaned)) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${cleaned}`;
      } else {
        merged.push(cleaned);
      }
    }
    segments.push(...(merged.length > 0 ? merged : [line]));
  }
  return segments;
}

export const offlineSmartEntryProvider: SmartEntryProvider = {
  id: 'dailyos-offline-smart-entry',
  isOffline: true,
  parse(input, context) {
    const trimmed = input.trim();
    if (!trimmed) {
      return { entries: [], warnings: ['Enter a phrase describing your income or expense.'] };
    }

    const today = context.referenceDate ?? getTodayBusinessDate(context.timezone);
    const globalDate = extractDateFromText(trimmed, today);
    const segments = splitSegments(trimmed);
    const entries: ParsedSmartEntry[] = [];
    const warnings: string[] = [];

    segments.forEach((segment, idx) => {
      const amountMinor = extractAmount(segment, context.currency);
      const { type, explicit: typeExplicit } = detectType(segment, trimmed);
      const { categoryId, categoryName, matched: catMatched } = detectCategory(
        segment,
        type,
        context.categories
      );
      const { accountId, accountName, matched: accMatched } = detectAccount(
        segment,
        trimmed,
        context.accounts,
        context.defaultAccountId
      );
      const localDate = extractDateFromText(segment, today);
      const transactionDate = localDate.explicit ? localDate.date : globalDate.date;

      const uncertainFields: ParsedSmartEntry['uncertainFields'] = [];
      if (amountMinor === null) {
        uncertainFields.push('amount');
        warnings.push(`Segment "${segment}" has no recognizable amount — please enter it manually.`);
      }
      if (!catMatched) uncertainFields.push('category');
      if (!accMatched) uncertainFields.push('account');
      if (!typeExplicit && !catMatched) uncertainFields.push('type');

      const confidence: ParsedSmartEntry['confidence'] =
        amountMinor === null
          ? 'low'
          : uncertainFields.length === 0 || (uncertainFields.length === 1 && uncertainFields[0] === 'account')
          ? 'high'
          : 'medium';

      entries.push({
        id: `smart_${idx}_${Date.now()}`,
        rawSegment: segment,
        type,
        amountMinor,
        categoryId,
        categoryName,
        accountId,
        accountName,
        description: buildCleanDescription(segment, categoryName),
        transactionDate,
        uncertainFields,
        confidence,
      });
    });

    return { entries, warnings };
  },
};

export function parseSmartEntryText(
  input: string,
  context: {
    accounts: FinancialAccount[];
    categories: FinancialCategory[];
    currency: string;
    timezone: string;
    defaultAccountId?: string;
    referenceDate?: string;
  }
): SmartEntryParseResult {
  return offlineSmartEntryProvider.parse(input, context) as SmartEntryParseResult;
}
