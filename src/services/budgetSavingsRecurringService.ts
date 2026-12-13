import type { DailyOSDatabase } from '../database/database';
import type {
  AppSettings,
  Budget,
  RecurringOccurrence,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  Transaction,
} from '../types/database';
import { assertSafeMinorAmount } from '../utilities/currency';
import {
  diffBusinessDays,
  getFinancialMonthRange,
  getNextRecurrenceDate,
  getTodayBusinessDate,
  getWeekRange,
  isDateWithinRange,
} from '../utilities/dates';
import { createId, makeOccurrenceKey } from '../utilities/identifiers';

export type BudgetHealth = 'green' | 'yellow' | 'orange' | 'red';

export interface BudgetStatus {
  budget: Budget;
  rangeStart: string;
  rangeEnd: string;
  allocatedMinor: number;
  spentMinor: number;
  projectedPendingMinor: number;
  remainingMinor: number;
  percentUsed: number;
  projectedPercent: number;
  daysRemaining: number;
  suggestedDailyAllowanceMinor: number;
  health: BudgetHealth;
}

export function getBudgetDateRange(
  budget: Budget,
  referenceDate: string,
  settings: Pick<AppSettings, 'weekStartDay' | 'financialMonthStartDay'>
): { startDate: string; endDate: string } {
  switch (budget.period) {
    case 'daily':
      return { startDate: referenceDate, endDate: referenceDate };
    case 'weekly':
      return getWeekRange(referenceDate, settings.weekStartDay);
    case 'monthly': {
      const m = getFinancialMonthRange(referenceDate, settings.financialMonthStartDay);
      return { startDate: m.startDate, endDate: m.endDate };
    }
    case 'custom':
      return {
        startDate: budget.startDate || referenceDate,
        endDate: budget.endDate || referenceDate,
      };
  }
}

export function calculateBudgetStatus(
  budget: Budget,
  transactions: Transaction[],
  settings: Pick<AppSettings, 'timezone' | 'weekStartDay' | 'financialMonthStartDay'>,
  referenceDate?: string
): BudgetStatus {
  const today = referenceDate ?? getTodayBusinessDate(settings.timezone);
  const { startDate, endDate } = getBudgetDateRange(budget, today, settings);

  let spentMinor = 0;
  let projectedPendingMinor = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue; // Exclude income and transfers
    if (tx.status === 'cancelled') continue;
    if (!isDateWithinRange(tx.transactionDate, startDate, endDate)) continue;
    if (budget.categoryId && tx.categoryId !== budget.categoryId) continue;

    if (tx.status === 'posted') {
      spentMinor += tx.amountMinor;
    } else if (tx.status === 'pending') {
      projectedPendingMinor += tx.amountMinor;
    }
  }

  const remainingMinor = budget.amountMinor - spentMinor;
  const percentUsed =
    budget.amountMinor > 0 ? Number(((spentMinor / budget.amountMinor) * 100).toFixed(1)) : 0;
  const projectedPercent =
    budget.amountMinor > 0
      ? Number((((spentMinor + projectedPendingMinor) / budget.amountMinor) * 100).toFixed(1))
      : 0;

  const daysRemaining = Math.max(1, diffBusinessDays(endDate, today) + 1);
  const suggestedDailyAllowanceMinor =
    remainingMinor > 0 ? Math.floor(remainingMinor / daysRemaining) : 0;

  let health: BudgetHealth = 'green';
  if (percentUsed >= 100) health = 'red';
  else if (percentUsed >= (budget.criticalThreshold || 90)) health = 'orange';
  else if (percentUsed >= (budget.warningThreshold || 70)) health = 'yellow';

  return {
    budget,
    rangeStart: startDate,
    rangeEnd: endDate,
    allocatedMinor: budget.amountMinor,
    spentMinor,
    projectedPendingMinor,
    remainingMinor,
    percentUsed,
    projectedPercent,
    daysRemaining,
    suggestedDailyAllowanceMinor,
    health,
  };
}

export async function saveBudget(
  db: DailyOSDatabase,
  input: Omit<Budget, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Budget> {
  assertSafeMinorAmount(input.amountMinor);
  if (input.amountMinor <= 0) throw new Error('Budget amount must be greater than zero.');
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.budgets.get(input.id) : undefined;
  const record: Budget = {
    ...input,
    id: existing?.id ?? createId('bud'),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.budgets.put(record);
  return record;
}

export async function deleteBudget(db: DailyOSDatabase, id: string): Promise<void> {
  await db.budgets.delete(id);
}

// =========================================================================
// SAVINGS GOALS
// =========================================================================

export interface SavingsGoalProgress {
  goal: SavingsGoal;
  savedMinor: number;
  remainingMinor: number;
  percentComplete: number;
  estimatedMonthlyRequiredMinor: number | null;
  contributionCount: number;
}

export function calculateSavingsGoalProgress(
  goal: SavingsGoal,
  contributions: SavingsContribution[],
  referenceDate?: string
): SavingsGoalProgress {
  const goalContribs = contributions.filter((c) => c.goalId === goal.id);
  // Ensure any linkedTransactionId is counted only once
  const seenLinked = new Set<string>();
  let savedMinor = 0;

  for (const c of goalContribs) {
    if (c.linkedTransactionId) {
      if (seenLinked.has(c.linkedTransactionId)) continue;
      seenLinked.add(c.linkedTransactionId);
    }
    savedMinor += c.type === 'withdrawal' ? -Math.abs(c.amountMinor) : Math.abs(c.amountMinor);
  }

  const remainingMinor = Math.max(0, goal.targetAmountMinor - savedMinor);
  const percentComplete =
    goal.targetAmountMinor > 0
      ? Number(Math.min(100, Math.max(0, (savedMinor / goal.targetAmountMinor) * 100)).toFixed(1))
      : 0;

  let estimatedMonthlyRequiredMinor: number | null = null;
  if (goal.targetDate && remainingMinor > 0) {
    const today = referenceDate ?? getTodayBusinessDate();
    const daysLeft = diffBusinessDays(goal.targetDate, today);
    if (daysLeft > 0) {
      const monthsLeft = Math.max(1, daysLeft / 30);
      estimatedMonthlyRequiredMinor = Math.ceil(remainingMinor / monthsLeft);
    } else {
      estimatedMonthlyRequiredMinor = remainingMinor;
    }
  }

  return {
    goal,
    savedMinor,
    remainingMinor,
    percentComplete,
    estimatedMonthlyRequiredMinor,
    contributionCount: goalContribs.length,
  };
}

export async function saveSavingsGoal(
  db: DailyOSDatabase,
  input: Omit<SavingsGoal, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<SavingsGoal> {
  assertSafeMinorAmount(input.targetAmountMinor);
  if (input.targetAmountMinor <= 0) throw new Error('Target amount must be greater than zero.');
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.savingsGoals.get(input.id) : undefined;
  const record: SavingsGoal = {
    ...input,
    id: existing?.id ?? createId('goal'),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.savingsGoals.put(record);
  return record;
}

export async function addSavingsContribution(
  db: DailyOSDatabase,
  input: {
    goalId: string;
    amountMinor: number;
    type: 'contribution' | 'withdrawal';
    mode: 'linked_transfer' | 'manual_allocation';
    sourceAccountId?: string;
    contributionDate: string;
    currency: string;
    notes?: string;
  }
): Promise<SavingsContribution> {
  assertSafeMinorAmount(input.amountMinor);
  if (input.amountMinor <= 0) throw new Error('Amount must be positive.');

  const goal = await db.savingsGoals.get(input.goalId);
  if (!goal) throw new Error('Savings goal not found.');

  const nowIso = new Date().toISOString();
  let linkedTransactionId: string | undefined;

  await db.transaction(
    'rw',
    [db.savingsContributions, db.transactions, db.savingsGoals],
    async () => {
      if (
        input.mode === 'linked_transfer' &&
        input.sourceAccountId &&
        goal.linkedAccountId &&
        input.sourceAccountId !== goal.linkedAccountId
      ) {
        linkedTransactionId = createId('tx');
        const fromAcc = input.type === 'contribution' ? input.sourceAccountId : goal.linkedAccountId;
        const toAcc = input.type === 'contribution' ? goal.linkedAccountId : input.sourceAccountId;
        await db.transactions.put({
          id: linkedTransactionId,
          type: 'transfer',
          status: 'posted',
          amountMinor: input.amountMinor,
          currency: input.currency,
          accountId: fromAcc,
          destinationAccountId: toAcc,
          description: `${input.type === 'contribution' ? 'Savings contribution' : 'Savings withdrawal'}: ${goal.name}`,
          transactionDate: input.contributionDate,
          tags: ['savings-goal'],
          notes: input.notes,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      const contrib: SavingsContribution = {
        id: createId('sc'),
        goalId: goal.id,
        amountMinor: input.amountMinor,
        type: input.type,
        mode: input.mode,
        sourceAccountId: input.sourceAccountId,
        linkedTransactionId,
        contributionDate: input.contributionDate,
        notes: input.notes,
        createdAt: nowIso,
      };
      await db.savingsContributions.put(contrib);

      // Update goal status to completed if target reached
      const allContribs = await db.savingsContributions.where('goalId').equals(goal.id).toArray();
      const prog = calculateSavingsGoalProgress(goal, allContribs);
      if (prog.savedMinor >= goal.targetAmountMinor && goal.status === 'active') {
        await db.savingsGoals.update(goal.id, { status: 'completed', updatedAt: nowIso });
      }
    }
  );

  const created = await db.savingsContributions
    .where('goalId')
    .equals(goal.id)
    .reverse()
    .first();
  return created!;
}

// =========================================================================
// RECURRING BILLS & TRANSACTIONS
// =========================================================================

export async function saveRecurringTransaction(
  db: DailyOSDatabase,
  input: Omit<RecurringTransaction, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<RecurringTransaction> {
  assertSafeMinorAmount(input.amountMinor);
  if (input.amountMinor <= 0) throw new Error('Recurring amount must be positive.');
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.recurringTransactions.get(input.id) : undefined;
  const record: RecurringTransaction = {
    ...input,
    id: existing?.id ?? createId('rec'),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.recurringTransactions.put(record);
  return record;
}

/**
 * Marks a specific recurring occurrence as paid atomically using a unique occurrenceKey
 * to prevent duplicate transactions across page refreshes or browser tabs.
 */
export async function markRecurringOccurrencePaid(
  db: DailyOSDatabase,
  recurrenceId: string,
  occurrenceDate?: string
): Promise<{ transaction: Transaction; occurrence: RecurringOccurrence; alreadyProcessed: boolean }> {
  const rec = await db.recurringTransactions.get(recurrenceId);
  if (!rec) throw new Error('Recurring schedule not found.');

  const targetDate = occurrenceDate || rec.nextDueDate;
  const occurrenceKey = makeOccurrenceKey(rec.id, targetDate);
  const nowIso = new Date().toISOString();

  return await db.transaction(
    'rw',
    [db.recurringOccurrences, db.transactions, db.recurringTransactions],
    async () => {
      const existingOcc = await db.recurringOccurrences
        .where('occurrenceKey')
        .equals(occurrenceKey)
        .first();

      if (existingOcc && existingOcc.transactionId) {
        const existingTx = await db.transactions.get(existingOcc.transactionId);
        if (existingTx) {
          return { transaction: existingTx, occurrence: existingOcc, alreadyProcessed: true };
        }
      }

      const tx: Transaction = {
        id: createId('tx'),
        type: rec.type,
        status: 'posted',
        amountMinor: rec.amountMinor,
        currency: rec.currency,
        accountId: rec.accountId,
        categoryId: rec.categoryId,
        description: rec.name,
        transactionDate: targetDate,
        tags: ['recurring'],
        notes: rec.notes,
        recurrenceId: rec.id,
        occurrenceKey,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.transactions.put(tx);

      const occ: RecurringOccurrence = {
        id: existingOcc?.id ?? createId('occ'),
        recurrenceId: rec.id,
        occurrenceDate: targetDate,
        occurrenceKey,
        status: 'paid',
        transactionId: tx.id,
        processedAt: nowIso,
        createdAt: existingOcc?.createdAt ?? nowIso,
      };
      await db.recurringOccurrences.put(occ);

      // Advance nextDueDate if we paid the current or later due occurrence
      if (targetDate >= rec.nextDueDate) {
        const nextDueDate = getNextRecurrenceDate(targetDate, rec.frequency, rec.startDate);
        const reachedEnd = rec.endDate && nextDueDate > rec.endDate;
        await db.recurringTransactions.update(rec.id, {
          nextDueDate,
          status: reachedEnd ? 'cancelled' : rec.status,
          updatedAt: nowIso,
        });
      }

      return { transaction: tx, occurrence: occ, alreadyProcessed: false };
    }
  );
}

export async function skipRecurringOccurrence(
  db: DailyOSDatabase,
  recurrenceId: string,
  occurrenceDate?: string
): Promise<void> {
  const rec = await db.recurringTransactions.get(recurrenceId);
  if (!rec) throw new Error('Recurring schedule not found.');
  const targetDate = occurrenceDate || rec.nextDueDate;
  const occurrenceKey = makeOccurrenceKey(rec.id, targetDate);
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.recurringOccurrences, db.recurringTransactions], async () => {
    const existing = await db.recurringOccurrences.where('occurrenceKey').equals(occurrenceKey).first();
    if (!existing) {
      await db.recurringOccurrences.put({
        id: createId('occ'),
        recurrenceId: rec.id,
        occurrenceDate: targetDate,
        occurrenceKey,
        status: 'skipped',
        processedAt: nowIso,
        createdAt: nowIso,
      });
    }
    const nextDueDate = getNextRecurrenceDate(targetDate, rec.frequency, rec.startDate);
    await db.recurringTransactions.update(rec.id, { nextDueDate, updatedAt: nowIso });
  });
}

/**
 * Safely processes user-approved autoPost recurring items that became due while closed.
 * Caps catch-up iterations per schedule to avoid runaway loops on old start dates.
 */
export async function processAutoPostRecurring(
  db: DailyOSDatabase,
  today: string
): Promise<number> {
  const activeAuto = await db.recurringTransactions
    .where('status')
    .equals('active')
    .filter((r) => r.autoPost && r.nextDueDate <= today)
    .toArray();

  let postedCount = 0;
  for (const rec of activeAuto) {
    let cursor = rec.nextDueDate;
    let guard = 0;
    while (cursor <= today && guard < 12) {
      if (rec.endDate && cursor > rec.endDate) break;
      const res = await markRecurringOccurrencePaid(db, rec.id, cursor);
      if (!res.alreadyProcessed) postedCount++;
      cursor = getNextRecurrenceDate(cursor, rec.frequency, rec.startDate);
      guard++;
    }
  }
  return postedCount;
}
