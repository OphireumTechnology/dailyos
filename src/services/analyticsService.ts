import type {
  AppSettings,
  Budget,
  FinancialAccount,
  FinancialCategory,
  FocusSession,
  Habit,
  HabitLog,
  JobApplication,
  Project,
  RecurringTransaction,
  Task,
  Transaction,
} from '../types/database';
import {
  addDaysToBusinessDate,
  addMonthsToBusinessDate,
  getFinancialMonthRange,
  getTodayBusinessDate,
  isDateWithinRange,
} from '../utilities/dates';
import { calculateBudgetStatus } from './budgetSavingsRecurringService';
import { calculateAllAccountBalances } from './financeService';

export interface DeterministicInsight {
  id: string;
  category: 'finance' | 'productivity' | 'career' | 'habits';
  severity: 'info' | 'warning' | 'success';
  message: string;
}

export interface MonthlyCashflowPoint {
  monthLabel: string;
  startDate: string;
  endDate: string;
  incomeMinor: number;
  expenseMinor: number;
  netSavingsMinor: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  amountMinor: number;
  percent: number;
  count: number;
}

export interface DailySpendingPoint {
  date: string;
  label: string;
  expenseMinor: number;
  incomeMinor: number;
}

export function buildMonthlyCashflowSeries(
  transactions: Transaction[],
  settings: Pick<AppSettings, 'timezone' | 'financialMonthStartDay'>,
  monthsCount = 6,
  referenceDate?: string
): MonthlyCashflowPoint[] {
  const today = referenceDate ?? getTodayBusinessDate(settings.timezone);
  const series: MonthlyCashflowPoint[] = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const ref = addMonthsToBusinessDate(today, -i);
    const range = getFinancialMonthRange(ref, settings.financialMonthStartDay);
    let incomeMinor = 0;
    let expenseMinor = 0;

    for (const tx of transactions) {
      if (tx.status !== 'posted' || tx.type === 'transfer') continue;
      if (!isDateWithinRange(tx.transactionDate, range.startDate, range.endDate)) continue;
      if (tx.type === 'income') incomeMinor += tx.amountMinor;
      if (tx.type === 'expense') expenseMinor += tx.amountMinor;
    }

    series.push({
      monthLabel: range.label.split(' ')[0].slice(0, 3) + ' ' + range.label.split(' ')[1]?.slice(-2),
      startDate: range.startDate,
      endDate: range.endDate,
      incomeMinor,
      expenseMinor,
      netSavingsMinor: incomeMinor - expenseMinor,
    });
  }

  return series;
}

export function buildCategoryBreakdown(
  transactions: Transaction[],
  categories: FinancialCategory[],
  startDate: string,
  endDate: string,
  kind: 'expense' | 'income' = 'expense'
): CategoryBreakdownItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, { amountMinor: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.status !== 'posted' || tx.type !== kind) continue;
    if (!isDateWithinRange(tx.transactionDate, startDate, endDate)) continue;
    const cid = tx.categoryId || (kind === 'expense' ? 'cat_exp_other' : 'cat_inc_other');
    const prev = totals.get(cid) ?? { amountMinor: 0, count: 0 };
    prev.amountMinor += tx.amountMinor;
    prev.count += 1;
    totals.set(cid, prev);
    grandTotal += tx.amountMinor;
  }

  const items: CategoryBreakdownItem[] = [];
  for (const [categoryId, stats] of totals.entries()) {
    const cat = catMap.get(categoryId);
    items.push({
      categoryId,
      name: cat?.name ?? 'Uncategorized',
      color: cat?.color ?? '#64748B',
      amountMinor: stats.amountMinor,
      percent: grandTotal > 0 ? Number(((stats.amountMinor / grandTotal) * 100).toFixed(1)) : 0,
      count: stats.count,
    });
  }

  return items.sort((a, b) => b.amountMinor - a.amountMinor);
}

export function buildDailySpendingSeries(
  transactions: Transaction[],
  daysCount: number,
  referenceDate?: string
): DailySpendingPoint[] {
  const today = referenceDate ?? getTodayBusinessDate();
  const points: DailySpendingPoint[] = [];

  for (let i = daysCount - 1; i >= 0; i--) {
    const date = addDaysToBusinessDate(today, -i);
    let expenseMinor = 0;
    let incomeMinor = 0;
    for (const tx of transactions) {
      if (tx.status !== 'posted' || tx.type === 'transfer' || tx.transactionDate !== date) continue;
      if (tx.type === 'expense') expenseMinor += tx.amountMinor;
      if (tx.type === 'income') incomeMinor += tx.amountMinor;
    }
    points.push({
      date,
      label: date.slice(5),
      expenseMinor,
      incomeMinor,
    });
  }
  return points;
}

export function buildWeeklyTaskCompletionSeries(tasks: Task[], referenceDate?: string) {
  const today = referenceDate ?? getTodayBusinessDate();
  const points: Array<{ date: string; label: string; completed: number; due: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDaysToBusinessDate(today, -i);
    const completed = tasks.filter((t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === date).length;
    const due = tasks.filter((t) => !t.archived && t.status !== 'cancelled' && t.dueDate === date).length;
    points.push({ date, label: date.slice(5), completed, due });
  }
  return points;
}

export function generateDeterministicInsights(params: {
  accounts: FinancialAccount[];
  categories: FinancialCategory[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringTransactions: RecurringTransaction[];
  tasks: Task[];
  projects: Project[];
  jobApplications: JobApplication[];
  habits: Habit[];
  habitLogs: HabitLog[];
  focusSessions: FocusSession[];
  settings: AppSettings;
  referenceDate?: string;
}): DeterministicInsight[] {
  const {
    accounts,
    categories,
    transactions,
    budgets,
    tasks,
    jobApplications,
    focusSessions,
    settings,
  } = params;

  const today = params.referenceDate ?? getTodayBusinessDate(settings.timezone);
  const insights: DeterministicInsight[] = [];

  // 1. Month-over-month category comparison ONLY when prior month has > 0 data
  const currMonth = getFinancialMonthRange(today, settings.financialMonthStartDay);
  const prevMonthRef = addMonthsToBusinessDate(currMonth.startDate, -1);
  const prevMonth = getFinancialMonthRange(prevMonthRef, settings.financialMonthStartDay);

  const currCats = buildCategoryBreakdown(transactions, categories, currMonth.startDate, currMonth.endDate, 'expense');
  const prevCats = buildCategoryBreakdown(transactions, categories, prevMonth.startDate, prevMonth.endDate, 'expense');
  const prevCatMap = new Map(prevCats.map((c) => [c.categoryId, c.amountMinor]));

  for (const cat of currCats.slice(0, 3)) {
    const prevAmt = prevCatMap.get(cat.categoryId);
    if (prevAmt && prevAmt > 0) {
      const pctChange = Math.round(((cat.amountMinor - prevAmt) / prevAmt) * 100);
      if (Math.abs(pctChange) >= 10) {
        insights.push({
          id: `ins_cat_${cat.categoryId}`,
          category: 'finance',
          severity: pctChange > 0 ? 'warning' : 'success',
          message: `Your ${cat.name} expenses ${pctChange > 0 ? 'increased' : 'decreased'} by ${Math.abs(pctChange)}% compared with last month.`,
        });
        break;
      }
    }
  }

  // 2. Budget utilization insight
  const monthlyBudget = budgets.find((b) => b.active && b.period === 'monthly' && !b.categoryId);
  if (monthlyBudget) {
    const st = calculateBudgetStatus(monthlyBudget, transactions, settings, today);
    insights.push({
      id: 'ins_monthly_budget',
      category: 'finance',
      severity: st.percentUsed >= 90 ? 'warning' : 'info',
      message: `You have used ${st.percentUsed}% of your ${monthlyBudget.name}.`,
    });
  }

  // 3. Negative account balance alert
  const balances = calculateAllAccountBalances(accounts, transactions);
  const negativeAccounts = balances.filter((a) => !a.archived && a.currentBalanceMinor < 0);
  if (negativeAccounts.length > 0) {
    insights.push({
      id: 'ins_neg_account',
      category: 'finance',
      severity: 'warning',
      message: `${negativeAccounts.map((a) => a.name).join(', ')} currently shows a negative balance.`,
    });
  }

  // 4. Tasks completed in the last 7 days
  const weekStart = addDaysToBusinessDate(today, -6);
  const completedThisWeek = tasks.filter(
    (t) =>
      t.status === 'completed' &&
      t.completedAt &&
      isDateWithinRange(t.completedAt.slice(0, 10), weekStart, today)
  ).length;
  if (completedThisWeek > 0) {
    insights.push({
      id: 'ins_tasks_week',
      category: 'productivity',
      severity: 'success',
      message: `You completed ${completedThisWeek} ${completedThisWeek === 1 ? 'task' : 'tasks'} in the last 7 days.`,
    });
  }

  // 5. Upcoming interviews in next 7 days
  const next7 = addDaysToBusinessDate(today, 7);
  const upcomingInterviews = jobApplications.filter(
    (j) =>
      j.interviewDate &&
      isDateWithinRange(j.interviewDate, today, next7) &&
      !['rejected', 'withdrawn', 'hired'].includes(j.status)
  );
  if (upcomingInterviews.length > 0) {
    insights.push({
      id: 'ins_interviews',
      category: 'career',
      severity: 'info',
      message: `You have ${upcomingInterviews.length} ${upcomingInterviews.length === 1 ? 'interview' : 'interviews'} scheduled in the next seven days.`,
    });
  }

  // 6. Focus minutes this week
  const weeklyFocusMins = focusSessions
    .filter((f) => f.completed && f.mode === 'focus' && isDateWithinRange(f.businessDate, weekStart, today))
    .reduce((acc, f) => acc + f.actualMinutes, 0);
  if (weeklyFocusMins > 0) {
    insights.push({
      id: 'ins_focus_week',
      category: 'productivity',
      severity: 'info',
      message: `You logged ${weeklyFocusMins} minutes of deep focus across the past 7 days.`,
    });
  }

  return insights;
}
