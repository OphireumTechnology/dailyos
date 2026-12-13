import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FinancialChartTooltip } from '../../components/ui/DataVisuals';
import { PageHeader, Select } from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  buildCategoryBreakdown,
  buildDailySpendingSeries,
  buildMonthlyCashflowSeries,
  buildWeeklyTaskCompletionSeries,
  generateDeterministicInsights,
} from '../../services/analyticsService';
import { calculateAllAccountBalances } from '../../services/financeService';
import { calculateHabitStats, calculateJobAnalytics } from '../../services/productivityService';
import { fromMinorUnits, toMinorUnits } from '../../utilities/currency';
import { addDaysToBusinessDate, getTodayBusinessDate, isDateWithinRange } from '../../utilities/dates';

export const AnalyticsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();

  const today = getTodayBusinessDate(settings.timezone);
  const [windowDays, setWindowDays] = useState<30 | 90 | 365>(90);
  const startDate = addDaysToBusinessDate(today, -(windowDays - 1));

  const accounts = useLiveQuery(() => db.accounts.toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), [db]) ?? [];
  const recurring = useLiveQuery(() => db.recurringTransactions.toArray(), [db]) ?? [];
  const tasks = useLiveQuery(() => db.tasks.toArray(), [db]) ?? [];
  const projects = useLiveQuery(() => db.projects.toArray(), [db]) ?? [];
  const jobApplications = useLiveQuery(() => db.jobApplications.toArray(), [db]) ?? [];
  const appHistory = useLiveQuery(() => db.applicationHistory.toArray(), [db]) ?? [];
  const habits = useLiveQuery(() => db.habits.toArray(), [db]) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), [db]) ?? [];
  const focusSessions = useLiveQuery(() => db.focusSessions.toArray(), [db]) ?? [];

  const insights = useMemo(
    () =>
      generateDeterministicInsights({
        accounts,
        categories,
        transactions,
        budgets,
        recurringTransactions: recurring,
        tasks,
        projects,
        jobApplications,
        habits,
        habitLogs,
        focusSessions,
        settings,
        referenceDate: today,
      }),
    [accounts, categories, transactions, budgets, recurring, tasks, projects, jobApplications, habits, habitLogs, focusSessions, settings, today]
  );

  const inRangeTx = useMemo(
    () => transactions.filter((t) => t.status === 'posted' && isDateWithinRange(t.transactionDate, startDate, today)),
    [transactions, startDate, today]
  );

  const totalIncome = inRangeTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amountMinor, 0);
  const totalExpense = inRangeTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amountMinor, 0);
  const avgDailyExpense = Math.round(totalExpense / windowDays);

  const largestExpenses = useMemo(
    () =>
      inRangeTx
        .filter((t) => t.type === 'expense')
        .sort((a, b) => b.amountMinor - a.amountMinor)
        .slice(0, 6),
    [inRangeTx]
  );

  const cashflow = useMemo(
    () =>
      buildMonthlyCashflowSeries(transactions, settings, 6, today).map((m) => ({
        name: m.monthLabel,
        Income: fromMinorUnits(m.incomeMinor, settings.currency),
        Expenses: fromMinorUnits(m.expenseMinor, settings.currency),
        Savings: fromMinorUnits(m.netSavingsMinor, settings.currency),
      })),
    [transactions, settings, today]
  );

  const categorySpend = useMemo(
    () => buildCategoryBreakdown(transactions, categories, startDate, today, 'expense'),
    [transactions, categories, startDate, today]
  );

  const dailySpend = useMemo(
    () =>
      buildDailySpendingSeries(transactions, Math.min(30, windowDays), today).map((p) => ({
        label: p.label,
        Spent: fromMinorUnits(p.expenseMinor, settings.currency),
      })),
    [transactions, windowDays, today, settings.currency]
  );

  const weeklyTaskStats = useMemo(
    () => buildWeeklyTaskCompletionSeries(tasks, today),
    [tasks, today]
  );

  const accountBalances = useMemo(
    () =>
      calculateAllAccountBalances(accounts.filter((a) => !a.archived), transactions).map((a) => ({
        name: a.name,
        Balance: fromMinorUnits(a.currentBalanceMinor, settings.currency),
      })),
    [accounts, transactions, settings.currency]
  );

  const jobAnalytics = useMemo(
    () => calculateJobAnalytics(jobApplications, appHistory),
    [jobApplications, appHistory]
  );

  const avgHabit30d = useMemo(() => {
    const active = habits.filter((h) => h.active);
    if (active.length === 0) return 0;
    const sum = active.reduce((s, h) => s + calculateHabitStats(h, habitLogs, today).monthlyCompletionRate, 0);
    return Math.round(sum / active.length);
  }, [habits, habitLogs, today]);

  const focusTotalMins = focusSessions
    .filter((f) => f.completed && f.mode === 'focus' && isDateWithinRange(f.businessDate, startDate, today))
    .reduce((s, f) => s + f.actualMinutes, 0);

  const formatMajorChart = (value: number) => fmt(toMinorUnits(String(value), settings.currency));
  const formatMinorChart = (value: number) => fmt(Math.round(value));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Local Intelligence"
        description="Deterministic rule-based financial and productivity insights computed locally from your verified records."
        actions={
          <Select
            value={String(windowDays)}
            onChange={(e) => setWindowDays(Number(e.target.value) as 30 | 90 | 365)}
            className="w-40"
          >
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="365">Last 12 Months</option>
          </Select>
        }
      />

      {/* Rule-Based Insights */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
          Deterministic Insights
        </h2>
        {insights.length === 0 ? (
          <p className="text-xs text-slate-500">
            Add more financial transactions, budgets, or tasks to generate period-over-period comparisons.
          </p>
        ) : (
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {insights.map((ins) => (
              <li key={ins.id} className="flex items-center justify-between gap-4 py-1.5 border-b last:border-0 border-slate-100 dark:border-slate-800">
                <span>{ins.message}</span>
                <span className="text-xs text-slate-400 capitalize shrink-0">{ins.category}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        {[
          { label: `${windowDays}d Income`, value: fmt(totalIncome) },
          { label: `${windowDays}d Expenses`, value: fmt(totalExpense) },
          { label: 'Avg Daily Expense', value: fmt(avgDailyExpense) },
          { label: '30d Habit Consistency', value: `${avgHabit30d}%` },
          { label: `${windowDays}d Focus Time`, value: `${focusTotalMins}m` },
          {
            label: 'Interview Conversion',
            value: jobAnalytics.interviewConversionRate === null ? 'N/A' : `${jobAnalytics.interviewConversionRate}%`,
          },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{item.label}</div>
            <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Monthly Cash Flow ({settings.currency})</h2>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-emerald-500" />Inc</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-red-500" />Exp</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-[#2563EB]" />Net</span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflow} barGap={3}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--dailyos-chart-grid)" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} width={52} />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  content={<FinancialChartTooltip formatValue={formatMajorChart} />}
                />
                <Bar dataKey="Income" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={22} animationDuration={450} />
                <Bar dataKey="Expenses" fill="#EF4444" radius={[5, 5, 0, 0]} maxBarSize={22} animationDuration={450} />
                <Bar dataKey="Savings" fill="#2563EB" radius={[5, 5, 0, 0]} maxBarSize={22} animationDuration={450} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Current Account Distribution ({settings.currency})</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={accountBalances} layout="vertical">
                <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="var(--dailyos-chart-grid)" />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                <YAxis dataKey="name" type="category" width={95} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  content={<FinancialChartTooltip formatValue={formatMajorChart} />}
                />
                <Bar dataKey="Balance" fill="#4F46E5" radius={[0, 5, 5, 0]} maxBarSize={22} animationDuration={450} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Spending by Category ({windowDays}d)</h2>
          {categorySpend.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No category expenses in this period.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categorySpend.slice(0, 8)}
                      dataKey="amountMinor"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={76}
                      paddingAngle={2}
                      strokeWidth={0}
                      animationDuration={450}
                    >
                      {categorySpend.slice(0, 8).map((c) => (
                        <Cell key={c.categoryId} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<FinancialChartTooltip formatValue={formatMinorChart} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="sm:col-span-7 space-y-2 text-xs">
                {categorySpend.slice(0, 6).map((c) => (
                  <div key={c.categoryId}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">{c.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {fmt(c.amountMinor)} · {c.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(4, c.percent)}%`, backgroundColor: c.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Largest Expenses ({windowDays}d)</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {largestExpenses.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">No expenses in this period.</p>
            ) : (
              largestExpenses.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-100 truncate">{t.description}</div>
                    <div className="text-xs text-slate-400 font-mono">{t.transactionDate}</div>
                  </div>
                  <span className="font-mono font-semibold text-red-600 dark:text-red-400 shrink-0 tabular-nums">
                    {fmt(t.amountMinor)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Daily Spending Trend (Last 30d)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySpend}>
                <defs>
                  <linearGradient id="analyticsDailyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--dailyos-chart-grid)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} width={52} />
                <Tooltip content={<FinancialChartTooltip formatValue={formatMajorChart} />} />
                <Area type="monotone" dataKey="Spent" stroke="#2563EB" strokeWidth={2} fill="url(#analyticsDailyGrad)" animationDuration={450} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Weekly Task Productivity (7d)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyTaskStats} barGap={4}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--dailyos-chart-grid)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} width={30} />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  content={<FinancialChartTooltip formatValue={(v) => `${v} tasks`} />}
                />
                <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={24} animationDuration={450} />
                <Bar dataKey="due" name="Scheduled Due" fill="#94A3B8" radius={[5, 5, 0, 0]} maxBarSize={24} animationDuration={450} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
