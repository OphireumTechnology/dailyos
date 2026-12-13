import { afterEach, describe, expect, it } from 'vitest';
import { createIsolatedDatabase, type DailyOSDatabase } from '../database/database';
import { initializePersonalWorkspace } from '../database/seed/defaults';
import {
  buildCategoryBreakdown,
  buildDailySpendingSeries,
  buildMonthlyCashflowSeries,
  buildWeeklyTaskCompletionSeries,
  generateDeterministicInsights,
} from '../services/analyticsService';
import {
  addSavingsContribution,
  saveBudget,
  saveRecurringTransaction,
  saveSavingsGoal,
} from '../services/budgetSavingsRecurringService';
import {
  archiveAccount,
  calculateAccountBalance,
  createAccount,
  createCategory,
  createTransaction,
  deleteOrReassignCategory,
  reactivateAccount,
  updateTransaction,
} from '../services/financeService';
import { syncLocalNotifications } from '../services/notificationService';
import {
  archiveTask,
  buildUnifiedCalendarItems,
  deleteRecurringTask,
  processDueRecurringTasks,
  saveCalendarEvent,
  saveHabit,
  saveJobApplication,
  saveProject,
  saveRecurringTask,
  saveTask,
  toggleRecurringTask,
} from '../services/productivityService';
import { addDaysToBusinessDate, getTodayBusinessDate } from '../utilities/dates';

const openDbs: DailyOSDatabase[] = [];

async function makeTestDb(label: string): Promise<DailyOSDatabase> {
  const db = createIsolatedDatabase(
    `test_mod_${label}_${Date.now()}_${Math.random().toString(36).slice(2)}`
  );
  openDbs.push(db);
  await initializePersonalWorkspace(db, {
    displayName: 'QA Engineer',
    language: 'en',
    currency: 'PHP',
    locale: 'en-PH',
    timezone: 'Asia/Manila',
    openingBalances: { cash: 1000000, bank: 5000000, gcash: 500000, maya: 200000, savings: 2000000 },
    monthlyIncomeTargetMinor: 8000000,
    dailyBudgetMinor: 150000,
    monthlyBudgetMinor: 3500000,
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

describe('Unified Calendar, Recurring Tasks, Notifications, Analytics & Lifecycle Coverage', () => {
  it('aggregates tasks, projects, job interviews, follow-ups, bills, savings, events, and scheduled habits without duplicating events', async () => {
    const db = await makeTestDb('calendar');
    const accounts = await db.accounts.toArray();

    await saveTask(db, {
      title: 'Prepare architecture review',
      priority: 'high',
      status: 'todo',
      dueDate: '2026-06-18',
      dueTime: '10:00',
      tags: ['work'],
    });
    await saveProject(db, {
      name: 'Mobile Companion',
      category: 'Software',
      status: 'development',
      priority: 'high',
      deadline: '2026-06-20',
      estimatedBudgetMinor: 500000,
      contractValueMinor: 1200000,
    });
    await saveJobApplication(db, {
      company: 'Ophireum Cloud',
      jobTitle: 'Staff Engineer',
      source: 'Referral',
      employmentType: 'full_time',
      workArrangement: 'remote',
      status: 'technical_interview',
      applicationDate: '2026-06-10',
      interviewDate: '2026-06-18',
      interviewTime: '14:30',
      followUpDate: '2026-06-22',
      currency: 'PHP',
    });
    await saveRecurringTransaction(db, {
      name: 'Fiber Internet',
      type: 'expense',
      amountMinor: 249900,
      currency: 'PHP',
      accountId: accounts[0].id,
      categoryId: 'cat_exp_utilities',
      frequency: 'monthly',
      startDate: '2026-06-01',
      nextDueDate: '2026-06-19',
      autoPost: false,
      reminderDays: 3,
      status: 'active',
    });
    await saveSavingsGoal(db, {
      name: 'Emergency Fund',
      targetAmountMinor: 10000000,
      targetDate: '2026-06-25',
      icon: 'PiggyBank',
      color: '#10B981',
      status: 'active',
    });
    await saveCalendarEvent(db, {
      title: 'Dentist Appointment',
      eventDate: '2026-06-18',
      startTime: '08:30',
      allDay: false,
      color: '#10B981',
    });
    await saveHabit(db, {
      name: 'Deep Reading',
      icon: 'BookOpen',
      color: '#2563EB',
      frequency: 'daily',
      scheduledWeekdays: [0, 1, 2, 3, 4, 5, 6],
      dailyTarget: 1,
      unit: 'session',
      startDate: '2026-06-18',
      active: true,
    });

    // db.events must only contain the single personal event (zero duplicated source records)
    expect(await db.events.count()).toBe(1);

    const items = buildUnifiedCalendarItems({
      tasks: await db.tasks.toArray(),
      projects: await db.projects.toArray(),
      jobApplications: await db.jobApplications.toArray(),
      recurringTransactions: await db.recurringTransactions.toArray(),
      savingsGoals: await db.savingsGoals.toArray(),
      events: await db.events.toArray(),
      habits: await db.habits.toArray(),
      habitWindowStart: '2026-06-18',
      habitWindowEnd: '2026-06-20',
    });

    const onJune18 = items.filter((i) => i.date === '2026-06-18');
    expect(onJune18.some((i) => i.kind === 'interview' && i.title.includes('Ophireum Cloud'))).toBe(true);
    expect(onJune18.some((i) => i.kind === 'task' && i.title.includes('Prepare architecture review'))).toBe(true);
    expect(onJune18.some((i) => i.kind === 'event' && i.title === 'Dentist Appointment')).toBe(true);
    expect(onJune18.some((i) => i.kind === 'habit' && i.title.includes('Deep Reading'))).toBe(true);

    expect(items.some((i) => i.kind === 'bill' && i.date === '2026-06-19')).toBe(true);
    expect(items.some((i) => i.kind === 'project' && i.date === '2026-06-20')).toBe(true);
    expect(items.some((i) => i.kind === 'followup' && i.date === '2026-06-22')).toBe(true);
    expect(items.some((i) => i.kind === 'savings' && i.date === '2026-06-25')).toBe(true);
    expect(items.filter((i) => i.kind === 'habit')).toHaveLength(3); // June 18, 19, 20
  });

  it('processes recurring tasks idempotently and supports archive/toggle/delete', async () => {
    const db = await makeTestDb('recurring_tasks');

    const rtask = await saveRecurringTask(db, {
      title: 'Weekly Financial Reconciliation',
      description: 'Review balances and budgets',
      priority: 'high',
      frequency: 'weekly',
      nextDueDate: '2026-06-15',
      tags: ['finance'],
      active: true,
    });

    // First run on 2026-06-15 generates exactly 1 task and advances nextDueDate by 7 days
    const created1 = await processDueRecurringTasks(db, '2026-06-15');
    expect(created1).toBe(1);
    const updatedDef = await db.recurringTasks.get(rtask.id);
    expect(updatedDef?.nextDueDate).toBe('2026-06-22');

    // Second run on same date produces 0 duplicates
    const created2 = await processDueRecurringTasks(db, '2026-06-15');
    expect(created2).toBe(0);
    const tasks = await db.tasks.toArray();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].recurrenceId).toBe(rtask.id);

    // Archive and restore generated task
    await archiveTask(db, tasks[0].id, true);
    expect((await db.tasks.get(tasks[0].id))?.archived).toBe(true);
    await archiveTask(db, tasks[0].id, false);
    expect((await db.tasks.get(tasks[0].id))?.archived).toBe(false);

    // Pause recurring task so advancing date to 2026-06-22 does NOT generate a new task
    await toggleRecurringTask(db, rtask.id);
    expect((await db.recurringTasks.get(rtask.id))?.active).toBe(false);
    expect(await processDueRecurringTasks(db, '2026-06-22')).toBe(0);

    await deleteRecurringTask(db, rtask.id);
    expect(await db.recurringTasks.count()).toBe(0);
  });

  it('synthesizes deduplicated local notifications across tasks, bills, budgets, interviews, savings, and backup', async () => {
    const db = await makeTestDb('notifications');
    const settings = (await db.settings.get('primary'))!;
    const today = getTodayBusinessDate(settings.timezone);
    const yesterday = addDaysToBusinessDate(today, -1);
    const tomorrow = addDaysToBusinessDate(today, 1);
    const in5Days = addDaysToBusinessDate(today, 5);
    const accounts = await db.accounts.toArray();

    // Overdue task + upcoming task
    await saveTask(db, { title: 'Submit Tax Form', priority: 'urgent', status: 'todo', dueDate: yesterday, tags: [] });
    await saveTask(db, { title: 'Send Client Invoice', priority: 'high', status: 'todo', dueDate: tomorrow, tags: [] });

    // Overdue bill + upcoming bill
    await saveRecurringTransaction(db, {
      name: 'Electricity Bill',
      type: 'expense',
      amountMinor: 350000,
      currency: 'PHP',
      accountId: accounts[0].id,
      categoryId: 'cat_exp_utilities',
      frequency: 'monthly',
      startDate: yesterday,
      nextDueDate: yesterday,
      autoPost: false,
      reminderDays: 3,
      status: 'active',
    });
    await saveRecurringTransaction(db, {
      name: 'Cloud Storage',
      type: 'expense',
      amountMinor: 14900,
      currency: 'PHP',
      accountId: accounts[0].id,
      categoryId: 'cat_exp_subscriptions',
      frequency: 'monthly',
      startDate: tomorrow,
      nextDueDate: tomorrow,
      autoPost: false,
      reminderDays: 3,
      status: 'active',
    });

    // Budget exceeded (100%+)
    await saveBudget(db, {
      name: 'Dining Cap',
      period: 'monthly',
      categoryId: 'cat_exp_food',
      amountMinor: 100000,
      warningThreshold: 70,
      criticalThreshold: 90,
      active: true,
    });
    await createTransaction(db, {
      type: 'expense',
      status: 'posted',
      amountMinor: 120000,
      currency: 'PHP',
      accountId: accounts[0].id,
      categoryId: 'cat_exp_food',
      description: 'Team Dinner',
      transactionDate: today,
    });

    // Upcoming interview
    await saveJobApplication(db, {
      company: 'Acme Tech',
      jobTitle: 'Lead Developer',
      source: 'LinkedIn',
      employmentType: 'full_time',
      workArrangement: 'remote',
      status: 'final_interview',
      interviewDate: tomorrow,
      interviewTime: '15:00',
      currency: 'PHP',
    });

    // Approaching savings goal deadline (not yet 100% funded)
    await saveSavingsGoal(db, {
      name: 'Laptop Upgrade',
      targetAmountMinor: 8000000,
      targetDate: in5Days,
      icon: 'Laptop',
      color: '#2563EB',
      status: 'active',
    });

    const addedFirst = await syncLocalNotifications(db);
    expect(addedFirst).toBeGreaterThanOrEqual(7);

    const list = await db.notifications.toArray();
    const categories = new Set(list.map((n) => n.category));
    expect(categories.has('task')).toBe(true);
    expect(categories.has('bill')).toBe(true);
    expect(categories.has('budget')).toBe(true);
    expect(categories.has('interview')).toBe(true);
    expect(categories.has('savings')).toBe(true);
    expect(categories.has('backup')).toBe(true);

    // Repeat run must deduplicate cleanly (0 new rows)
    const addedSecond = await syncLocalNotifications(db);
    expect(addedSecond).toBe(0);
  });

  it('computes accurate deterministic analytics and refuses to fabricate prior-month % comparisons when prior spending is zero', async () => {
    const db = await makeTestDb('analytics');
    const settings = (await db.settings.get('primary'))!;
    const accounts = await db.accounts.toArray();
    const categories = await db.categories.toArray();

    // Only current month (2026-06) has Food expense, prior month (2026-05) has 0
    await createTransaction(db, {
      type: 'expense',
      status: 'posted',
      amountMinor: 500000,
      currency: 'PHP',
      accountId: accounts[0].id,
      categoryId: 'cat_exp_food',
      description: 'June Groceries',
      transactionDate: '2026-06-10',
    });

    const noPriorInsights = generateDeterministicInsights({
      accounts,
      categories,
      transactions: await db.transactions.toArray(),
      budgets: [],
      recurringTransactions: [],
      tasks: [],
      projects: [],
      jobApplications: [],
      habits: [],
      habitLogs: [],
      focusSessions: [],
      settings,
      referenceDate: '2026-06-15',
    });
    expect(noPriorInsights.some((i) => i.id.startsWith('ins_cat_'))).toBe(false);

    // Now add prior month (2026-05) Food expense of PHP 2,500 -> June is +100%
    await createTransaction(db, {
      type: 'expense',
      status: 'posted',
      amountMinor: 250000,
      currency: 'PHP',
      accountId: accounts[0].id,
      categoryId: 'cat_exp_food',
      description: 'May Groceries',
      transactionDate: '2026-05-12',
    });

    const txs = await db.transactions.toArray();
    const withPriorInsights = generateDeterministicInsights({
      accounts,
      categories,
      transactions: txs,
      budgets: [],
      recurringTransactions: [],
      tasks: [],
      projects: [],
      jobApplications: [],
      habits: [],
      habitLogs: [],
      focusSessions: [],
      settings,
      referenceDate: '2026-06-15',
    });
    const foodInsight = withPriorInsights.find((i) => i.id === 'ins_cat_cat_exp_food');
    expect(foodInsight?.message).toContain('increased by 100%');

    const cashflow = buildMonthlyCashflowSeries(txs, settings, 6, '2026-06-15');
    expect(cashflow).toHaveLength(6);
    expect(cashflow[5].expenseMinor).toBe(500000);
    expect(cashflow[4].expenseMinor).toBe(250000);

    const breakdown = buildCategoryBreakdown(txs, categories, '2026-06-01', '2026-06-30', 'expense');
    expect(breakdown).toHaveLength(1);
    expect(breakdown[0].percent).toBe(100);

    const daily = buildDailySpendingSeries(txs, 30, '2026-06-15');
    expect(daily).toHaveLength(30);
    expect(daily.find((d) => d.date === '2026-06-10')?.expenseMinor).toBe(500000);

    await saveTask(db, {
      title: 'Shipped Feature',
      priority: 'medium',
      status: 'completed',
      dueDate: '2026-06-15',
      tags: [],
    });
    const weeklyTasks = buildWeeklyTaskCompletionSeries(await db.tasks.toArray(), '2026-06-15');
    expect(weeklyTasks).toHaveLength(7);
  });

  it('handles account archive/reactivate, category reassignment, transaction edits, savings goal archive, and active timer recovery', async () => {
    const db = await makeTestDb('lifecycle');

    // Account create, archive, reactivate
    const acc = await createAccount(db, {
      name: 'Business Checking',
      type: 'bank',
      currency: 'PHP',
      openingBalanceMinor: 1000000,
      includeInAvailableBalance: true,
      color: '#2563EB',
      icon: 'Landmark',
    });
    await archiveAccount(db, acc.id);
    expect((await db.accounts.get(acc.id))?.archived).toBe(true);
    await reactivateAccount(db, acc.id);
    expect((await db.accounts.get(acc.id))?.archived).toBe(false);

    // Custom category + transaction + safe reassignment
    const customCat = await createCategory(db, {
      name: 'Workspace Gear',
      kind: 'expense',
      color: '#7C3AED',
      icon: 'Laptop',
    });
    const tx = await createTransaction(db, {
      type: 'expense',
      status: 'posted',
      amountMinor: 200000,
      currency: 'PHP',
      accountId: acc.id,
      categoryId: customCat.id,
      description: 'Mechanical Keyboard',
      transactionDate: '2026-06-15',
    });

    // Editing transaction updates calculated balance
    await updateTransaction(db, tx.id, { amountMinor: 150000 });
    const balAfterEdit = calculateAccountBalance(acc, await db.transactions.toArray());
    expect(balAfterEdit.currentBalanceMinor).toBe(850000); // 10,000 - 1,500

    // Reassign custom category to cat_exp_shopping and delete old category
    const reassignRes = await deleteOrReassignCategory(db, customCat.id, 'cat_exp_shopping');
    expect(reassignRes.reassignedCount).toBe(1);
    expect(await db.categories.get(customCat.id)).toBeUndefined();
    expect((await db.transactions.get(tx.id))?.categoryId).toBe('cat_exp_shopping');

    // Savings goal contribution + archive
    const goal = await saveSavingsGoal(db, {
      name: 'Travel Fund',
      targetAmountMinor: 500000,
      linkedAccountId: acc.id,
      icon: 'Plane',
      color: '#0891B2',
      status: 'active',
    });
    await addSavingsContribution(db, {
      goalId: goal.id,
      amountMinor: 100000,
      type: 'contribution',
      mode: 'manual_allocation',
      contributionDate: '2026-06-15',
      currency: 'PHP',
    });
    await db.savingsGoals.update(goal.id, { status: 'archived' });
    expect((await db.savingsGoals.get(goal.id))?.status).toBe('archived');

    // Active focus timer persistence & elapsed recovery simulation
    const startedMs = Date.now() - 120_000; // started 2 minutes ago
    await db.activeTimers.put({
      id: 'primary',
      sessionKey: 'foc_persist_01',
      mode: 'focus',
      status: 'running',
      durationMs: 1_500_000,
      elapsedMs: 0,
      startedAtMs: startedMs,
      ownerTabId: 'tab_test',
      completedSessionsCount: 0,
      updatedAt: new Date().toISOString(),
    });
    const persisted = await db.activeTimers.get('primary');
    expect(persisted?.status).toBe('running');
    const elapsedMs = (persisted?.elapsedMs ?? 0) + (Date.now() - (persisted?.startedAtMs ?? Date.now()));
    expect(elapsedMs).toBeGreaterThanOrEqual(119_000);
    expect(Math.max(0, (persisted?.durationMs ?? 0) - elapsedMs)).toBeLessThanOrEqual(1_381_000);
  });
});
