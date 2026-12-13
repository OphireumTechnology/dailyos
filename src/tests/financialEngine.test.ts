import { afterEach, describe, expect, it } from 'vitest';
import { createIsolatedDatabase, type DailyOSDatabase } from '../database/database';
import { initializePersonalWorkspace } from '../database/seed/defaults';
import {
  addSavingsContribution,
  calculateBudgetStatus,
  calculateSavingsGoalProgress,
  markRecurringOccurrencePaid,
  processAutoPostRecurring,
  saveBudget,
  saveRecurringTransaction,
  saveSavingsGoal,
} from '../services/budgetSavingsRecurringService';
import {
  calculateAccountBalance,
  calculateFinancialSummary,
  createTransaction,
  deleteTransaction,
  predictResultingAccountBalance,
  updateTransaction,
} from '../services/financeService';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../utilities/currency';
import { getNextRecurrenceDate } from '../utilities/dates';

const openDbs: DailyOSDatabase[] = [];

async function makeTestDb(name: string): Promise<DailyOSDatabase> {
  const db = createIsolatedDatabase(`test_fin_${name}_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  openDbs.push(db);
  await initializePersonalWorkspace(db, {
    displayName: 'Test User',
    language: 'en',
    currency: 'PHP',
    locale: 'en-PH',
    timezone: 'Asia/Manila',
    openingBalances: {
      cash: 0,
      bank: 0,
      gcash: 0,
      maya: 0,
      savings: 0,
    },
    monthlyIncomeTargetMinor: toMinorUnits(50000, 'PHP'),
    dailyBudgetMinor: toMinorUnits(1000, 'PHP'),
    monthlyBudgetMinor: toMinorUnits(20000, 'PHP'),
    defaultTaskPriority: 'medium',
    workStartTime: '09:00',
    workEndTime: '18:00',
    focusDurationMinutes: 25,
    weekStartDay: 1,
    theme: 'light',
  });
  return db;
}

afterEach(async () => {
  while (openDbs.length > 0) {
    const db = openDbs.pop()!;
    db.close();
    await db.delete();
  }
});

describe('DailyOS Financial Engine & Exact Acceptance Scenarios', () => {
  it('handles exact integer minor units (centavos) without floating point drift', () => {
    expect(toMinorUnits('150.25', 'PHP')).toBe(15025);
    expect(toMinorUnits(0.1, 'PHP') + toMinorUnits(0.2, 'PHP')).toBe(30);
    expect(fromMinorUnits(15025, 'PHP')).toBe(150.25);
    expect(formatMoney(15025, 'PHP', 'en-PH')).toContain('150.25');
    expect(formatMoney(15025, 'PHP', 'en-PH', { privacyMode: true })).toBe('₱••••••');
  });

  it('passes Section 36 Financial Acceptance Scenario step-by-step with exact centavo accuracy', async () => {
    const db = await makeTestDb('sec36');
    const refDate = '2026-06-15';
    const settings = (await db.settings.get('primary'))!;

    const getState = async () => {
      const accounts = await db.accounts.toArray();
      const transactions = await db.transactions.toArray();
      const summary = calculateFinancialSummary(accounts, transactions, settings, refDate);
      const cash = calculateAccountBalance(accounts.find((a) => a.id === 'acc_cash')!, transactions);
      const savings = calculateAccountBalance(accounts.find((a) => a.id === 'acc_savings')!, transactions);
      return { summary, cash, savings };
    };

    // Initial state: Cash 0, Savings 0, Daily Budget 1,000, Monthly Budget 20,000, Zero-income savings rate = null (N/A)
    const init = await getState();
    expect(init.cash.currentBalanceMinor).toBe(0);
    expect(init.savings.currentBalanceMinor).toBe(0);
    expect(init.summary.savingsRatePercent).toBeNull();

    // 1. Add income: 50,000.00 Salary to Cash
    await createTransaction(db, {
      type: 'income',
      amountMinor: toMinorUnits(50000, 'PHP'),
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_inc_salary',
      description: 'Monthly Salary',
      transactionDate: refDate,
    });

    // 2. Add expense: 250.00 Food and Dining from Cash
    await createTransaction(db, {
      type: 'expense',
      amountMinor: toMinorUnits(250, 'PHP'),
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_exp_food',
      description: 'Lunch',
      transactionDate: refDate,
    });

    // 3. Add expense: 150.00 Transportation from Cash
    await createTransaction(db, {
      type: 'expense',
      amountMinor: toMinorUnits(150, 'PHP'),
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_exp_transport',
      description: 'Transportation',
      transactionDate: refDate,
    });

    // 4. Add expense: 50.00 Coffee from Cash
    const coffeeTx = await createTransaction(db, {
      type: 'expense',
      amountMinor: toMinorUnits(50, 'PHP'),
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_exp_food',
      description: 'Coffee',
      transactionDate: refDate,
    });

    // 5. Add transfer: 5,000.00 from Cash to Savings
    await createTransaction(db, {
      type: 'transfer',
      amountMinor: toMinorUnits(5000, 'PHP'),
      currency: 'PHP',
      accountId: 'acc_cash',
      destinationAccountId: 'acc_savings',
      description: 'Monthly savings allocation',
      transactionDate: refDate,
    });

    // Expected after step 5:
    // Cash = 44,550.00, Savings = 5,000.00, Total Available = 49,550.00
    // Monthly Income = 50,000.00, Monthly Expenses = 450.00
    // Daily Remaining Budget = 550.00, Monthly Remaining Budget = 19,550.00
    const step5 = await getState();
    expect(step5.cash.currentBalanceMinor).toBe(4455000);
    expect(step5.savings.currentBalanceMinor).toBe(500000);
    expect(step5.summary.totalAvailableBalanceMinor).toBe(4955000);
    expect(step5.summary.monthlyIncomeMinor).toBe(5000000);
    expect(step5.summary.monthlyExpenseMinor).toBe(45000);
    expect(step5.summary.dailyRemainingBudgetMinor).toBe(55000);
    expect(step5.summary.monthlyRemainingBudgetMinor).toBe(1955000);

    // 6. Edit coffee expense from 50.00 to 100.00
    await updateTransaction(db, coffeeTx.id, { amountMinor: toMinorUnits(100, 'PHP') });
    const step6 = await getState();
    expect(step6.cash.currentBalanceMinor).toBe(4450000);
    expect(step6.summary.monthlyExpenseMinor).toBe(50000);
    expect(step6.summary.dailyRemainingBudgetMinor).toBe(50000);

    // 7. Delete coffee expense
    await deleteTransaction(db, coffeeTx.id);
    const step7 = await getState();
    expect(step7.cash.currentBalanceMinor).toBe(4460000);
    expect(step7.summary.monthlyExpenseMinor).toBe(40000);
    expect(step7.summary.dailyRemainingBudgetMinor).toBe(60000);
  });

  it('excludes pending and cancelled transactions from posted balances and rejects same-account transfers', async () => {
    const db = await makeTestDb('pending_cancelled');
    const refDate = '2026-06-15';

    await createTransaction(db, {
      type: 'income',
      status: 'posted',
      amountMinor: 100000,
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_inc_salary',
      description: 'Posted income',
      transactionDate: refDate,
    });
    await createTransaction(db, {
      type: 'expense',
      status: 'pending',
      amountMinor: 40000,
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_exp_food',
      description: 'Pending charge',
      transactionDate: refDate,
    });
    await createTransaction(db, {
      type: 'expense',
      status: 'cancelled',
      amountMinor: 30000,
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_exp_food',
      description: 'Cancelled charge',
      transactionDate: refDate,
    });

    const cash = (await db.accounts.get('acc_cash'))!;
    const txs = await db.transactions.toArray();
    const bal = calculateAccountBalance(cash, txs);

    expect(bal.currentBalanceMinor).toBe(100000);
    expect(bal.pendingNetMinor).toBe(-40000);

    // Predict overdraft balance
    const predicted = predictResultingAccountBalance(cash, txs, {
      type: 'expense',
      status: 'posted',
      amountMinor: 150000,
      accountId: 'acc_cash',
    });
    expect(predicted).toBe(-50000);

    // Reject same-account transfer
    await expect(
      createTransaction(db, {
        type: 'transfer',
        amountMinor: 5000,
        currency: 'PHP',
        accountId: 'acc_cash',
        destinationAccountId: 'acc_cash',
        description: 'Invalid self transfer',
        transactionDate: refDate,
      })
    ).rejects.toThrow();
  });

  it('computes budget thresholds, single-counted savings goal progress, and duplicate-safe recurring bills', async () => {
    const db = await makeTestDb('budgets_savings_recurring');
    const settings = (await db.settings.get('primary'))!;
    const refDate = '2026-06-15';

    // Category budget with posted + pending expenses
    const foodBudget = await saveBudget(db, {
      name: 'Food Monthly',
      period: 'monthly',
      categoryId: 'cat_exp_food',
      amountMinor: 100000, // 1,000 PHP
      warningThreshold: 70,
      criticalThreshold: 90,
      active: true,
    });

    await createTransaction(db, {
      type: 'expense',
      status: 'posted',
      amountMinor: 80000, // 80% => yellow
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_exp_food',
      description: 'Posted dining',
      transactionDate: refDate,
    });
    await createTransaction(db, {
      type: 'expense',
      status: 'pending',
      amountMinor: 25000, // projected 105%
      currency: 'PHP',
      accountId: 'acc_cash',
      categoryId: 'cat_exp_food',
      description: 'Pending catering',
      transactionDate: refDate,
    });

    const txs = await db.transactions.toArray();
    const bStatus = calculateBudgetStatus(foodBudget, txs, settings, refDate);
    expect(bStatus.spentMinor).toBe(80000);
    expect(bStatus.projectedPendingMinor).toBe(25000);
    expect(bStatus.percentUsed).toBe(80);
    expect(bStatus.projectedPercent).toBe(105);
    expect(bStatus.health).toBe('yellow');

    // Savings goal with linked transfer (must count once and move funds between accounts)
    const goal = await saveSavingsGoal(db, {
      name: 'Emergency Fund',
      targetAmountMinor: 500000,
      linkedAccountId: 'acc_savings',
      icon: 'PiggyBank',
      color: '#4F46E5',
      status: 'active',
    });

    const contrib = await addSavingsContribution(db, {
      goalId: goal.id,
      amountMinor: 200000,
      type: 'contribution',
      mode: 'linked_transfer',
      sourceAccountId: 'acc_cash',
      contributionDate: refDate,
      currency: 'PHP',
    });
    expect(contrib.linkedTransactionId).toBeDefined();

    const contribs = await db.savingsContributions.toArray();
    const gProg = calculateSavingsGoalProgress(goal, contribs, refDate);
    expect(gProg.savedMinor).toBe(200000);
    expect(gProg.percentComplete).toBe(40);

    // Duplicate-safe recurring bill + shorter-month date clamping
    expect(getNextRecurrenceDate('2026-01-31', 'monthly', '2026-01-31')).toBe('2026-02-28');
    expect(getNextRecurrenceDate('2024-01-31', 'monthly', '2024-01-31')).toBe('2024-02-29');

    const rec = await saveRecurringTransaction(db, {
      name: 'Fiber Internet',
      type: 'expense',
      amountMinor: 169900,
      currency: 'PHP',
      accountId: 'acc_gcash',
      categoryId: 'cat_exp_internet',
      frequency: 'monthly',
      startDate: '2026-06-15',
      nextDueDate: '2026-06-15',
      autoPost: true,
      reminderDays: 3,
      status: 'active',
    });

    const firstPay = await markRecurringOccurrencePaid(db, rec.id, '2026-06-15');
    expect(firstPay.alreadyProcessed).toBe(false);
    // Calling again for same occurrenceDate must NOT duplicate transaction
    const secondPay = await markRecurringOccurrencePaid(db, rec.id, '2026-06-15');
    expect(secondPay.alreadyProcessed).toBe(true);
    expect(secondPay.transaction.id).toBe(firstPay.transaction.id);

    const updatedRec = (await db.recurringTransactions.get(rec.id))!;
    expect(updatedRec.nextDueDate).toBe('2026-07-15');

    // Auto-post catch-up when date advances to 2026-07-15
    const autoCount = await processAutoPostRecurring(db, '2026-07-15');
    expect(autoCount).toBe(1);
    const repeatAutoCount = await processAutoPostRecurring(db, '2026-07-15');
    expect(repeatAutoCount).toBe(0);
  });
});
