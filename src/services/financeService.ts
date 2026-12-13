import type { DailyOSDatabase } from '../database/database';
import type {
  AppSettings,
  FinancialAccount,
  FinancialCategory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/database';
import { assertSafeMinorAmount } from '../utilities/currency';
import { getFinancialMonthRange, getTodayBusinessDate, isDateWithinRange } from '../utilities/dates';
import { createId } from '../utilities/identifiers';
import { accountInputSchema, transactionInputSchema } from '../utilities/validation';

export interface AccountWithBalance extends FinancialAccount {
  currentBalanceMinor: number;
  postedIncomeMinor: number;
  postedExpenseMinor: number;
  postedTransfersInMinor: number;
  postedTransfersOutMinor: number;
  pendingNetMinor: number;
}

export interface FinancialSummary {
  totalAvailableBalanceMinor: number;
  netWorthMinor: number;
  monthlyIncomeMinor: number;
  monthlyExpenseMinor: number;
  netSavingsMinor: number;
  savingsRatePercent: number | null; // null => display "N/A"
  todayExpenseMinor: number;
  todayIncomeMinor: number;
  dailyBudgetMinor: number;
  dailyRemainingBudgetMinor: number;
  monthlyBudgetMinor: number;
  monthlyRemainingBudgetMinor: number;
  monthRange: { startDate: string; endDate: string; label: string };
}

/**
 * Pure centavo-exact account balance calculation.
 * Only POSTED transactions affect actual balances.
 */
export function calculateAccountBalance(
  account: FinancialAccount,
  transactions: Transaction[]
): AccountWithBalance {
  let postedIncomeMinor = 0;
  let postedExpenseMinor = 0;
  let postedTransfersInMinor = 0;
  let postedTransfersOutMinor = 0;
  let pendingNetMinor = 0;

  for (const tx of transactions) {
    if (tx.status === 'cancelled') continue;

    if (tx.status === 'pending') {
      if (tx.type === 'income' && tx.accountId === account.id) pendingNetMinor += tx.amountMinor;
      else if (tx.type === 'expense' && tx.accountId === account.id) pendingNetMinor -= tx.amountMinor;
      else if (tx.type === 'transfer') {
        if (tx.accountId === account.id) pendingNetMinor -= tx.amountMinor;
        if (tx.destinationAccountId === account.id) pendingNetMinor += tx.amountMinor;
      }
      continue;
    }

    // status === 'posted'
    if (tx.type === 'income' && tx.accountId === account.id) {
      postedIncomeMinor += tx.amountMinor;
    } else if (tx.type === 'expense' && tx.accountId === account.id) {
      postedExpenseMinor += tx.amountMinor;
    } else if (tx.type === 'transfer') {
      if (tx.accountId === account.id) {
        postedTransfersOutMinor += tx.amountMinor;
      }
      if (tx.destinationAccountId === account.id) {
        postedTransfersInMinor += tx.amountMinor;
      }
    }
  }

  const currentBalanceMinor =
    account.openingBalanceMinor +
    postedIncomeMinor -
    postedExpenseMinor +
    postedTransfersInMinor -
    postedTransfersOutMinor;

  return {
    ...account,
    currentBalanceMinor,
    postedIncomeMinor,
    postedExpenseMinor,
    postedTransfersInMinor,
    postedTransfersOutMinor,
    pendingNetMinor,
  };
}

export function calculateAllAccountBalances(
  accounts: FinancialAccount[],
  transactions: Transaction[]
): AccountWithBalance[] {
  return accounts.map((acc) => calculateAccountBalance(acc, transactions));
}

export function calculateFinancialSummary(
  accounts: FinancialAccount[],
  transactions: Transaction[],
  settings: Pick<AppSettings, 'timezone' | 'financialMonthStartDay' | 'dailyBudgetMinor' | 'monthlyBudgetMinor'>,
  referenceDate?: string
): FinancialSummary {
  const today = referenceDate ?? getTodayBusinessDate(settings.timezone);
  const monthRange = getFinancialMonthRange(today, settings.financialMonthStartDay);
  const accountBalances = calculateAllAccountBalances(accounts, transactions);

  let totalAvailableBalanceMinor = 0;
  let netWorthMinor = 0;

  for (const acc of accountBalances) {
    netWorthMinor += acc.currentBalanceMinor;
    if (acc.includeInAvailableBalance && !acc.archived) {
      totalAvailableBalanceMinor += acc.currentBalanceMinor;
    }
  }

  let monthlyIncomeMinor = 0;
  let monthlyExpenseMinor = 0;
  let todayExpenseMinor = 0;
  let todayIncomeMinor = 0;

  for (const tx of transactions) {
    if (tx.status !== 'posted') continue;
    // Transfers NEVER count as income or expenses
    if (tx.type === 'transfer') continue;

    if (isDateWithinRange(tx.transactionDate, monthRange.startDate, monthRange.endDate)) {
      if (tx.type === 'income') monthlyIncomeMinor += tx.amountMinor;
      if (tx.type === 'expense') monthlyExpenseMinor += tx.amountMinor;
    }

    if (tx.transactionDate === today) {
      if (tx.type === 'expense') todayExpenseMinor += tx.amountMinor;
      if (tx.type === 'income') todayIncomeMinor += tx.amountMinor;
    }
  }

  const netSavingsMinor = monthlyIncomeMinor - monthlyExpenseMinor;
  const savingsRatePercent =
    monthlyIncomeMinor === 0 ? null : Number(((netSavingsMinor / monthlyIncomeMinor) * 100).toFixed(1));

  const dailyRemainingBudgetMinor = settings.dailyBudgetMinor - todayExpenseMinor;
  const monthlyRemainingBudgetMinor = settings.monthlyBudgetMinor - monthlyExpenseMinor;

  return {
    totalAvailableBalanceMinor,
    netWorthMinor,
    monthlyIncomeMinor,
    monthlyExpenseMinor,
    netSavingsMinor,
    savingsRatePercent,
    todayExpenseMinor,
    todayIncomeMinor,
    dailyBudgetMinor: settings.dailyBudgetMinor,
    dailyRemainingBudgetMinor,
    monthlyBudgetMinor: settings.monthlyBudgetMinor,
    monthlyRemainingBudgetMinor,
    monthRange,
  };
}

/**
 * Predicts whether adding or updating a transaction would make the source account negative.
 */
export function predictResultingAccountBalance(
  account: FinancialAccount,
  existingTransactions: Transaction[],
  draft: {
    id?: string;
    type: TransactionType;
    status: TransactionStatus;
    amountMinor: number;
    accountId: string;
    destinationAccountId?: string;
  }
): number {
  const filtered = draft.id
    ? existingTransactions.filter((t) => t.id !== draft.id)
    : existingTransactions;
  const base = calculateAccountBalance(account, filtered).currentBalanceMinor;
  if (draft.status !== 'posted') return base;

  if (draft.type === 'income' && draft.accountId === account.id) {
    return base + draft.amountMinor;
  }
  if (draft.type === 'expense' && draft.accountId === account.id) {
    return base - draft.amountMinor;
  }
  if (draft.type === 'transfer') {
    if (draft.accountId === account.id) return base - draft.amountMinor;
    if (draft.destinationAccountId === account.id) return base + draft.amountMinor;
  }
  return base;
}

export interface CreateTransactionInput {
  type: TransactionType;
  status?: TransactionStatus;
  amountMinor: number;
  currency: string;
  accountId: string;
  destinationAccountId?: string;
  categoryId?: string;
  projectId?: string;
  merchant?: string;
  description: string;
  paymentMethod?: string;
  transactionDate: string;
  transactionTime?: string;
  tags?: string[];
  notes?: string;
  recurrenceId?: string;
  occurrenceKey?: string;
}

export async function createTransaction(
  db: DailyOSDatabase,
  input: CreateTransactionInput
): Promise<Transaction> {
  const parsed = transactionInputSchema.parse({
    ...input,
    status: input.status ?? 'posted',
    tags: input.tags ?? [],
  });
  assertSafeMinorAmount(parsed.amountMinor);

  const account = await db.accounts.get(parsed.accountId);
  if (!account) throw new Error('Selected source account does not exist.');

  if (parsed.type === 'transfer') {
    if (!parsed.destinationAccountId || parsed.destinationAccountId === parsed.accountId) {
      throw new Error('Transfer source and destination accounts must be different.');
    }
    const dest = await db.accounts.get(parsed.destinationAccountId);
    if (!dest) throw new Error('Selected destination account does not exist.');
  }

  const nowIso = new Date().toISOString();
  const tx: Transaction = {
    id: createId('tx'),
    ...parsed,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.transaction('rw', [db.transactions, db.activityLogs], async () => {
    await db.transactions.put(tx);
    await db.activityLogs.put({
      id: createId('act'),
      module: 'finance',
      action: 'create_transaction',
      summary: `${tx.type}: ${tx.description}`,
      entityId: tx.id,
      createdAt: nowIso,
    });
  });

  return tx;
}

export async function createTransactionsAtomically(
  db: DailyOSDatabase,
  inputs: CreateTransactionInput[]
): Promise<Transaction[]> {
  if (inputs.length === 0) return [];
  const nowIso = new Date().toISOString();
  const prepared: Transaction[] = [];

  for (const input of inputs) {
    const parsed = transactionInputSchema.parse({
      ...input,
      status: input.status ?? 'posted',
      tags: input.tags ?? [],
    });
    assertSafeMinorAmount(parsed.amountMinor);
    prepared.push({
      id: createId('tx'),
      ...parsed,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  await db.transaction('rw', [db.transactions, db.activityLogs], async () => {
    await db.transactions.bulkPut(prepared);
    await db.activityLogs.put({
      id: createId('act'),
      module: 'finance',
      action: 'bulk_create_transactions',
      summary: `Saved ${prepared.length} transactions via Smart Entry`,
      createdAt: nowIso,
    });
  });

  return prepared;
}

export async function updateTransaction(
  db: DailyOSDatabase,
  id: string,
  updates: Partial<CreateTransactionInput>
): Promise<Transaction> {
  const existing = await db.transactions.get(id);
  if (!existing) throw new Error('Transaction not found.');

  const merged = {
    ...existing,
    ...updates,
    tags: updates.tags ?? existing.tags,
  };
  const parsed = transactionInputSchema.parse(merged);
  assertSafeMinorAmount(parsed.amountMinor);

  const updated: Transaction = {
    ...existing,
    ...parsed,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };

  await db.transactions.put(updated);
  return updated;
}

export async function deleteTransaction(db: DailyOSDatabase, id: string): Promise<void> {
  await db.transactions.delete(id);
}

export async function bulkDeleteTransactions(db: DailyOSDatabase, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.transactions.bulkDelete(ids);
}

export async function duplicateTransaction(db: DailyOSDatabase, id: string): Promise<Transaction> {
  const existing = await db.transactions.get(id);
  if (!existing) throw new Error('Transaction not found.');
  const nowIso = new Date().toISOString();
  const copy: Transaction = {
    ...existing,
    id: createId('tx'),
    description: `${existing.description} (Copy)`,
    recurrenceId: undefined,
    occurrenceKey: undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.transactions.put(copy);
  return copy;
}

export async function createAccount(
  db: DailyOSDatabase,
  input: Omit<FinancialAccount, 'id' | 'archived' | 'createdAt' | 'updatedAt'>
): Promise<FinancialAccount> {
  const parsed = accountInputSchema.parse(input);
  assertSafeMinorAmount(parsed.openingBalanceMinor);
  const nowIso = new Date().toISOString();
  const account: FinancialAccount = {
    id: createId('acc'),
    ...parsed,
    archived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.accounts.put(account);
  return account;
}

export async function updateAccount(
  db: DailyOSDatabase,
  id: string,
  updates: Partial<Omit<FinancialAccount, 'id' | 'createdAt'>>
): Promise<FinancialAccount> {
  const existing = await db.accounts.get(id);
  if (!existing) throw new Error('Account not found.');
  const updated: FinancialAccount = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  assertSafeMinorAmount(updated.openingBalanceMinor);
  await db.accounts.put(updated);
  return updated;
}

export async function archiveAccount(db: DailyOSDatabase, id: string): Promise<void> {
  await db.accounts.update(id, { archived: true, updatedAt: new Date().toISOString() });
}

export async function reactivateAccount(db: DailyOSDatabase, id: string): Promise<void> {
  await db.accounts.update(id, { archived: false, updatedAt: new Date().toISOString() });
}

export async function createCategory(
  db: DailyOSDatabase,
  input: { name: string; kind: 'income' | 'expense'; color: string; icon: string }
): Promise<FinancialCategory> {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error('Category name is required.');
  const category: FinancialCategory = {
    id: createId(`cat_${input.kind === 'income' ? 'inc' : 'exp'}`),
    name: trimmed,
    kind: input.kind,
    color: input.color || '#2563EB',
    icon: input.icon || 'Tag',
    isDefault: false,
    archived: false,
    createdAt: new Date().toISOString(),
  };
  await db.categories.put(category);
  return category;
}

export async function deleteOrReassignCategory(
  db: DailyOSDatabase,
  categoryId: string,
  reassignToCategoryId?: string
): Promise<{ archived: boolean; reassignedCount: number }> {
  const txRefs = await db.transactions.where('categoryId').equals(categoryId).toArray();
  const budgetRefs = await db.budgets.where('categoryId').equals(categoryId).toArray();
  const recRefs = await db.recurringTransactions.where('categoryId').equals(categoryId).toArray();

  const totalRefs = txRefs.length + budgetRefs.length + recRefs.length;

  if (totalRefs === 0) {
    await db.categories.delete(categoryId);
    return { archived: false, reassignedCount: 0 };
  }

  if (reassignToCategoryId && reassignToCategoryId !== categoryId) {
    await db.transaction('rw', [db.transactions, db.budgets, db.recurringTransactions, db.categories], async () => {
      for (const tx of txRefs) {
        await db.transactions.update(tx.id, { categoryId: reassignToCategoryId });
      }
      for (const b of budgetRefs) {
        await db.budgets.update(b.id, { categoryId: reassignToCategoryId });
      }
      for (const r of recRefs) {
        await db.recurringTransactions.update(r.id, { categoryId: reassignToCategoryId });
      }
      await db.categories.delete(categoryId);
    });
    return { archived: false, reassignedCount: totalRefs };
  }

  // Safe archive if referenced and no reassignment chosen
  await db.categories.update(categoryId, { archived: true });
  return { archived: true, reassignedCount: 0 };
}
