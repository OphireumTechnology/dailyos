import { describe, expect, it } from 'vitest';
import { buildDefaultAccounts, buildDefaultCategories } from '../database/seed/defaults';
import { parseSmartEntryText } from '../services/smartEntryService';

const nowIso = '2026-06-15T00:00:00.000Z';
const accounts = buildDefaultAccounts('PHP', nowIso);
const categories = buildDefaultCategories(nowIso);

const ctx = {
  accounts,
  categories,
  currency: 'PHP',
  timezone: 'Asia/Manila',
  referenceDate: '2026-06-15',
};

describe('Offline Smart Entry Parser (English & Filipino)', () => {
  it('parses multi-expense English sentence: "Spent 250 on lunch and 150 on transportation."', () => {
    const res = parseSmartEntryText('Spent 250 on lunch and 150 on transportation.', ctx);
    expect(res.entries).toHaveLength(2);
    expect(res.entries[0].type).toBe('expense');
    expect(res.entries[0].amountMinor).toBe(25000);
    expect(res.entries[0].categoryName).toBe('Food and Dining');

    expect(res.entries[1].type).toBe('expense');
    expect(res.entries[1].amountMinor).toBe(15000);
    expect(res.entries[1].categoryName).toBe('Transportation');
  });

  it('parses Filipino salary income: "Nakareceive ako ng 25000 na sahod."', () => {
    const res = parseSmartEntryText('Nakareceive ako ng 25000 na sahod.', ctx);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].type).toBe('income');
    expect(res.entries[0].amountMinor).toBe(2500000);
    expect(res.entries[0].categoryName).toBe('Salary');
  });

  it('parses Filipino utility payment with GCash: "Nagbayad ng 1500 sa kuryente gamit ang GCash."', () => {
    const res = parseSmartEntryText('Nagbayad ng 1500 sa kuryente gamit ang GCash.', ctx);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].type).toBe('expense');
    expect(res.entries[0].amountMinor).toBe(150000);
    expect(res.entries[0].categoryName).toBe('Electricity');
    expect(res.entries[0].accountName).toBe('GCash');
  });

  it('parses decimal peso amount & relative yesterday date: "Bought groceries worth ₱1,250.50 yesterday."', () => {
    const res = parseSmartEntryText('Bought groceries worth ₱1,250.50 yesterday.', ctx);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].type).toBe('expense');
    expect(res.entries[0].amountMinor).toBe(125050);
    expect(res.entries[0].categoryName).toBe('Groceries');
    expect(res.entries[0].transactionDate).toBe('2026-06-14');
  });

  it('never invents missing amounts and flags uncertainFields explicitly', () => {
    const res = parseSmartEntryText('Paid for random items at mall', ctx);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].amountMinor).toBeNull();
    expect(res.entries[0].uncertainFields).toContain('amount');
    expect(res.entries[0].confidence).toBe('low');
    expect(res.warnings.length).toBeGreaterThan(0);
  });
});
