import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  CheckSquare,
  FileText,
  FolderKanban,
  SlidersHorizontal,
  Sparkles,
  Timer,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FinancialChartTooltip } from '../../components/ui/DataVisuals';
import { Button, Modal } from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useProfile, useSettings } from '../../hooks/useAppHooks';
import {
  buildCategoryBreakdown,
  buildDailySpendingSeries,
  buildMonthlyCashflowSeries,
  buildWeeklyTaskCompletionSeries,
  generateDeterministicInsights,
} from '../../services/analyticsService';
import { calculateFinancialSummary } from '../../services/financeService';
import { calculateProjectStats } from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import type { AppSettings } from '../../types/database';
import { fromMinorUnits, toMinorUnits } from '../../utilities/currency';
import {
  addDaysToBusinessDate,
  formatDisplayDate,
  getTodayBusinessDate,
  isDateWithinRange,
} from '../../utilities/dates';

export const ExecutiveOverviewPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const profile = useProfile();
  const fmt = useCurrencyFormatter();
  const navigate = useNavigate();
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  const [now, setNow] = useState(() => new Date());
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [widgetModal, setWidgetModal] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const accounts = useLiveQuery(() => db.accounts.toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), [db]) ?? [];
  const recurring = useLiveQuery(() => db.recurringTransactions.where('status').equals('active').toArray(), [db]) ?? [];
  const tasks = useLiveQuery(() => db.tasks.filter((t) => !t.archived).toArray(), [db]) ?? [];
  const notes = useLiveQuery(() => db.notes.filter((n) => !n.trashed && !n.archived).toArray(), [db]) ?? [];
  const projects = useLiveQuery(() => db.projects.filter((p) => !p.archived).toArray(), [db]) ?? [];
  const applications = useLiveQuery(() => db.jobApplications.toArray(), [db]) ?? [];
  const habits = useLiveQuery(() => db.habits.filter((h) => h.active).toArray(), [db]) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), [db]) ?? [];
  const focusSessions = useLiveQuery(() => db.focusSessions.toArray(), [db]) ?? [];

  const today = getTodayBusinessDate(settings.timezone, now);
  const rangeStart = addDaysToBusinessDate(today, -(rangeDays - 1));
  const next14 = addDaysToBusinessDate(today, 14);
  const w = settings.dashboardWidgets;

  const summary = useMemo(
    () => calculateFinancialSummary(accounts, transactions, settings, today),
    [accounts, transactions, settings, today]
  );

  const cashflowSeries = useMemo(
    () =>
      buildMonthlyCashflowSeries(transactions, settings, 6, today).map((p) => ({
        name: p.monthLabel,
        Income: fromMinorUnits(p.incomeMinor, settings.currency),
        Expenses: fromMinorUnits(p.expenseMinor, settings.currency),
        Net: fromMinorUnits(p.netSavingsMinor, settings.currency),
      })),
    [transactions, settings, today]
  );

  const categoryDonut = useMemo(
    () => buildCategoryBreakdown(transactions, categories, rangeStart, today, 'expense'),
    [transactions, categories, rangeStart, today]
  );

  const dailyTrend = useMemo(
    () =>
      buildDailySpendingSeries(transactions, rangeDays === 7 ? 7 : 14, today).map((p) => ({
        label: p.label,
        Spent: fromMinorUnits(p.expenseMinor, settings.currency),
      })),
    [transactions, rangeDays, today, settings.currency]
  );

  const weeklyTasks = useMemo(
    () => buildWeeklyTaskCompletionSeries(tasks, today),
    [tasks, today]
  );

  const habitHeatmapDays = useMemo(() => {
    const days: Array<{ date: string; completedCount: number; ratio: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const date = addDaysToBusinessDate(today, -i);
      const completedCount = habitLogs.filter((l) => l.businessDate === date && l.completed).length;
      const ratio = habits.length > 0 ? completedCount / habits.length : 0;
      days.push({ date, completedCount, ratio });
    }
    return days;
  }, [habitLogs, habits.length, today]);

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
        jobApplications: applications,
        habits,
        habitLogs,
        focusSessions,
        settings,
        referenceDate: today,
      }),
    [accounts, categories, transactions, budgets, recurring, tasks, projects, applications, habits, habitLogs, focusSessions, settings, today]
  );

  // Productivity KPIs
  const tasksDueToday = tasks.filter((t) => t.dueDate === today && !['completed', 'cancelled'].includes(t.status));
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const activeProjects = projects.filter((p) => !['completed', 'cancelled'].includes(p.status));
  const upcomingInterviews = applications
    .filter((j) => j.interviewDate && j.interviewDate >= today && !['rejected', 'withdrawn', 'hired'].includes(j.status))
    .sort((a, b) => (a.interviewDate || '').localeCompare(b.interviewDate || ''));
  const todayHabitsDone = habitLogs.filter((l) => l.businessDate === today && l.completed).length;
  const habitPct = habits.length > 0 ? Math.round((todayHabitsDone / habits.length) * 100) : 0;
  const focusTodayMins = focusSessions
    .filter((f) => f.completed && f.mode === 'focus' && f.businessDate === today)
    .reduce((sum, f) => sum + f.actualMinutes, 0);

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [transactions]
  );
  const upcomingBills = useMemo(
    () =>
      recurring
        .filter((r) => r.type === 'expense' && r.nextDueDate <= next14)
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
        .slice(0, 5),
    [recurring, next14]
  );
  const recentNotes = useMemo(
    () => [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4),
    [notes]
  );

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const liveDateLabel = new Intl.DateTimeFormat(settings.locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: settings.timezone,
  }).format(now);
  const liveTimeLabel = new Intl.DateTimeFormat(settings.locale, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: settings.timeFormat === '12h',
    timeZone: settings.timezone,
  }).format(now);

  const formatMajorChart = (value: number) => fmt(toMinorUnits(String(value), settings.currency));
  const formatMinorChart = (value: number) => fmt(Math.round(value));
  const dailyBudgetUsedPct =
    summary.dailyBudgetMinor > 0
      ? Math.min(100, Math.round((summary.todayExpenseMinor / summary.dailyBudgetMinor) * 100))
      : summary.todayExpenseMinor > 0
      ? 100
      : 0;

  const toggleWidget = async (key: keyof AppSettings['dashboardWidgets']) => {
    await db.settings.update('primary', {
      dashboardWidgets: {
        ...settings.dashboardWidgets,
        [key]: !settings.dashboardWidgets[key],
      },
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end justify-between pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {liveDateLabel} · {liveTimeLabel}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {greeting}, {profile?.displayName || 'User'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                  rangeDays === d
                    ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <Button size="sm" variant="secondary" onClick={() => setWidgetModal(true)}>
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Customize
          </Button>
          <Button size="sm" onClick={() => openQuickAction('smart_entry')}>
            <Sparkles className="w-3.5 h-3.5" />
            Smart Entry
          </Button>
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div className="flex flex-wrap gap-2">
        {[
          { label: 'Add Expense', icon: <ArrowUpRight className="w-3.5 h-3.5 text-red-500" />, onClick: () => openQuickAction('expense') },
          { label: 'Add Income', icon: <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />, onClick: () => openQuickAction('income') },
          { label: 'Transfer Funds', icon: <ArrowLeftRight className="w-3.5 h-3.5 text-blue-500" />, onClick: () => openQuickAction('transfer') },
          { label: 'Add Task', icon: <CheckSquare className="w-3.5 h-3.5 text-indigo-500" />, onClick: () => openQuickAction('task') },
          { label: 'Add Note', icon: <FileText className="w-3.5 h-3.5 text-amber-500" />, onClick: () => navigate('/notes') },
          { label: 'Add Project', icon: <FolderKanban className="w-3.5 h-3.5 text-violet-500" />, onClick: () => navigate('/projects') },
          { label: 'Add Job App', icon: <Briefcase className="w-3.5 h-3.5 text-cyan-600" />, onClick: () => navigate('/applications') },
          { label: 'Start Focus', icon: <Timer className="w-3.5 h-3.5 text-emerald-600" />, onClick: () => navigate('/focus') },
        ].map((qa) => (
          <button
            key={qa.label}
            type="button"
            onClick={qa.onClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1525] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#151F33] transition-colors cursor-pointer whitespace-nowrap"
          >
            {qa.icon}
            {qa.label}
          </button>
        ))}
      </div>

      {/* 6 Primary Financial KPIs */}
      {w.financialSummary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {[
            {
              label: 'Available Balance',
              value: fmt(summary.totalAvailableBalanceMinor),
              sub: `Net Worth ${fmt(summary.netWorthMinor)}`,
              accent: 'text-slate-900 dark:text-white',
            },
            {
              label: 'Monthly Income',
              value: fmt(summary.monthlyIncomeMinor),
              sub: `Target ${fmt(settings.monthlyIncomeTargetMinor)}`,
              accent: 'text-emerald-600 dark:text-emerald-400',
            },
            {
              label: 'Monthly Expenses',
              value: fmt(summary.monthlyExpenseMinor),
              sub: `${summary.monthRange.label}`,
              accent: 'text-red-600 dark:text-red-400',
            },
            {
              label: 'Net Savings',
              value: fmt(summary.netSavingsMinor),
              sub: `Rate ${summary.savingsRatePercent === null ? 'N/A' : `${summary.savingsRatePercent}%`}`,
              accent: summary.netSavingsMinor >= 0 ? 'text-slate-900 dark:text-white' : 'text-red-600 dark:text-red-400',
            },
            {
              label: "Today's Spending",
              value: fmt(summary.todayExpenseMinor),
              sub: `Allowance ${fmt(summary.dailyBudgetMinor)}`,
              accent: 'text-slate-900 dark:text-white',
            },
            {
              label: 'Daily Budget Left',
              value: fmt(summary.dailyRemainingBudgetMinor),
              sub: `${dailyBudgetUsedPct}% of daily allowance`,
              barPct: dailyBudgetUsedPct,
              barOver: summary.dailyRemainingBudgetMinor < 0,
              accent: summary.dailyRemainingBudgetMinor < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400',
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {card.label}
              </div>
              <div className={`mt-1.5 text-lg font-bold font-mono tabular-nums tracking-tight truncate ${card.accent}`}>
                {card.value}
              </div>
              {'barPct' in card && typeof card.barPct === 'number' ? (
                <div className="mt-2.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        card.barOver ? 'bg-red-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${card.barPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 truncate">
                  {card.sub}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 6 Productivity KPIs */}
      {w.productivitySummary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {[
            { label: 'Tasks Due Today', value: String(tasksDueToday.length), to: '/tasks' },
            { label: 'Completed Tasks', value: String(completedTasksCount), to: '/tasks' },
            { label: 'Active Projects', value: String(activeProjects.length), to: '/projects' },
            { label: 'Upcoming Interviews', value: String(upcomingInterviews.length), to: '/applications' },
            { label: 'Habit Completion', value: `${habitPct}%`, to: '/habits' },
            { label: 'Focus Today', value: `${focusTodayMins}m`, to: '/focus' },
          ].map((card) => (
            <Link
              key={card.label}
              to={card.to}
              className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/40 dark:hover:bg-[#151F33]/60 transition-colors"
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">{card.label}</div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {card.value}
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Financial Alerts / Deterministic Insights */}
      {w.financialAlerts && insights.length > 0 && (
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Local Intelligence Summary
            </h2>
            <Link to="/analytics" className="text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline">
              Full Analytics →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {insights.slice(0, 6).map((ins) => (
              <div
                key={ins.id}
                className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 py-1.5"
              >
                <AlertTriangle
                  className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                    ins.severity === 'warning'
                      ? 'text-amber-500'
                      : ins.severity === 'success'
                      ? 'text-emerald-500'
                      : 'text-[#2563EB]'
                  }`}
                />
                <span>{ins.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {w.incomeVsExpense && (
          <div className="lg:col-span-7 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Income vs Expenses ({settings.currency})
              </h2>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                  Income
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-red-500" />
                  Expenses
                </span>
              </div>
            </div>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashflowSeries} barGap={4}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--dailyos-chart-grid)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} width={52} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    content={<FinancialChartTooltip formatValue={formatMajorChart} />}
                  />
                  <Bar dataKey="Income" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={28} animationDuration={450} />
                  <Bar dataKey="Expenses" fill="#EF4444" radius={[5, 5, 0, 0]} maxBarSize={28} animationDuration={450} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {w.categoryDonut && (
          <div className="lg:col-span-5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Category Spending ({rangeDays}d)
            </h2>
            {categoryDonut.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-xs text-slate-400">
                No expenses recorded in this window.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-5 h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryDonut.slice(0, 6)}
                        dataKey="amountMinor"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={68}
                        paddingAngle={2}
                        strokeWidth={0}
                        animationDuration={450}
                      >
                        {categoryDonut.slice(0, 6).map((c) => (
                          <Cell key={c.categoryId} fill={c.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<FinancialChartTooltip formatValue={formatMinorChart} />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="sm:col-span-7 space-y-2.5 text-xs">
                  {categoryDonut.slice(0, 6).map((c) => (
                    <div key={c.categoryId}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: c.color }} />
                          <span className="truncate text-slate-700 dark:text-slate-200 font-medium">{c.name}</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {c.percent}%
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
        )}

        {w.dailyTrend && (
          <div className="lg:col-span-6 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Daily Expense Trend
            </h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyTrend}>
                  <defs>
                    <linearGradient id="overviewExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#2563EB" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--dailyos-chart-grid)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} width={52} />
                  <Tooltip content={<FinancialChartTooltip formatValue={formatMajorChart} />} />
                  <Area
                    type="monotone"
                    dataKey="Spent"
                    stroke="#2563EB"
                    strokeWidth={2}
                    fill="url(#overviewExpenseGrad)"
                    animationDuration={450}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {w.netSavingsTrend && (
          <div className="lg:col-span-6 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Monthly Net Savings Trend
            </h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cashflowSeries}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--dailyos-chart-grid)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--dailyos-chart-tick)' }} width={52} />
                  <Tooltip content={<FinancialChartTooltip formatValue={formatMajorChart} />} />
                  <Line
                    type="monotone"
                    dataKey="Net"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#10B981', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                    animationDuration={450}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {w.taskCompletion && (
          <div className="lg:col-span-6 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Weekly Task Completion
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {weeklyTasks.reduce((s, d) => s + d.completed, 0)} completed (7d)
              </span>
            </div>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyTasks} barGap={4}>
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
        )}

        {w.habitHeatmap && (
          <div className="lg:col-span-6 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Habit Completion Heatmap (14d)
              </h2>
              <Link to="/habits" className="text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline">
                Open Habits →
              </Link>
            </div>
            {habits.length === 0 ? (
              <div className="h-36 flex items-center justify-center text-xs text-slate-400">
                Create daily habits to track your 14-day completion heatmap.
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-7 gap-2">
                  {habitHeatmapDays.map((d) => {
                    const isTodayCell = d.date === today;
                    const bg =
                      d.ratio === 0
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500'
                        : d.ratio < 0.4
                        ? 'bg-emerald-200/90 dark:bg-emerald-950/90 text-emerald-900 dark:text-emerald-200'
                        : d.ratio < 0.75
                        ? 'bg-emerald-400 dark:bg-emerald-700 text-white'
                        : 'bg-emerald-600 dark:bg-emerald-500 text-white';
                    return (
                      <div
                        key={d.date}
                        title={`${d.date}: ${d.completedCount}/${habits.length} habits completed`}
                        className={`h-14 rounded-lg ${bg} flex flex-col items-center justify-center font-mono tabular-nums text-[10px] transition-transform duration-150 hover:scale-[1.04] ${
                          isTodayCell ? 'ring-2 ring-[var(--dailyos-accent)] ring-offset-1 dark:ring-offset-[#0E1525]' : ''
                        }`}
                      >
                        <span className="font-semibold">{d.date.slice(8)}</span>
                        <span className="opacity-90">{d.completedCount}/{habits.length}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    Today: {todayHabitsDone}/{habits.length} ({habitPct}%)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span>Less</span>
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 dark:bg-slate-800" />
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-200 dark:bg-emerald-950" />
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400 dark:bg-emerald-700" />
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
                    <span>More</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dashboard Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {w.recentTransactions && (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Transactions</h2>
              <Link to="/transactions" className="text-xs text-[#2563EB] hover:underline">View all</Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {recentTransactions.length === 0 ? (
                <p className="py-6 text-center text-slate-400">No transactions logged yet.</p>
              ) : (
                recentTransactions.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-100 truncate">{t.description}</div>
                      <div className="text-slate-400 font-mono">{t.transactionDate}</div>
                    </div>
                    <span
                      className={`font-mono font-semibold shrink-0 tabular-nums ${
                        t.type === 'income' ? 'text-emerald-600' : t.type === 'expense' ? 'text-red-600' : 'text-blue-600'
                      }`}
                    >
                      {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}
                      {fmt(t.amountMinor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {w.todayTasks && (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Today&apos;s Tasks</h2>
              <Link to="/tasks" className="text-xs text-[#2563EB] hover:underline">View all</Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {tasksDueToday.length === 0 ? (
                <p className="py-6 text-center text-slate-400">No open tasks due today.</p>
              ) : (
                tasksDueToday.slice(0, 6).map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-100 truncate">{t.title}</span>
                    <span className="capitalize text-slate-400 shrink-0">{t.priority}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {w.upcomingBills && (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Upcoming Bills (14d)</h2>
              <Link to="/recurring" className="text-xs text-[#2563EB] hover:underline">Manage</Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {upcomingBills.length === 0 ? (
                <p className="py-6 text-center text-slate-400">No bills due in the next 14 days.</p>
              ) : (
                upcomingBills.map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-100 truncate">{b.name}</div>
                      <div className={`font-mono ${b.nextDueDate < today ? 'text-red-600' : 'text-slate-400'}`}>
                        Due {formatDisplayDate(b.nextDueDate, settings.locale)}
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white shrink-0">
                      {fmt(b.amountMinor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Row: Active Projects, Upcoming Interviews, Recent Notes & Weekly Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {w.activeProjects && (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Active Projects</h2>
              <Link to="/projects" className="text-xs text-[#2563EB] hover:underline">Open</Link>
            </div>
            <div className="space-y-3">
              {activeProjects.slice(0, 4).map((p) => {
                const st = calculateProjectStats(p, tasks, transactions);
                return (
                  <div key={p.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{p.name}</span>
                      <span className="font-mono text-slate-500">{st.progressPercent}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${st.progressPercent}%` }} />
                    </div>
                  </div>
                );
              })}
              {activeProjects.length === 0 && <p className="text-xs text-slate-400 py-4 text-center">No active projects.</p>}
            </div>
          </div>
        )}

        {w.upcomingInterviews && (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Upcoming Interviews</h2>
              <Link to="/applications" className="text-xs text-[#2563EB] hover:underline">Pipeline</Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {upcomingInterviews.slice(0, 4).map((j) => (
                <div key={j.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-100 truncate">{j.company}</div>
                    <div className="text-slate-400 truncate">{j.jobTitle}</div>
                  </div>
                  <span className="font-mono text-[#2563EB] shrink-0">{j.interviewDate}</span>
                </div>
              ))}
              {upcomingInterviews.length === 0 && <p className="text-xs text-slate-400 py-6 text-center">No interviews scheduled.</p>}
            </div>
          </div>
        )}

        {w.recentNotes && (
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Notes &amp; 7d Tasks</h2>
              <Link to="/notes" className="text-xs text-[#2563EB] hover:underline">Notebook</Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs mb-3">
              {recentNotes.map((n) => (
                <div key={n.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-100 truncate">{n.title}</span>
                  <span className="text-slate-400 shrink-0">{n.category}</span>
                </div>
              ))}
              {recentNotes.length === 0 && <p className="text-xs text-slate-400 py-3 text-center">No notes yet.</p>}
            </div>
            {w.taskCompletion && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex justify-between font-mono">
                <span>7d Completed: {weeklyTasks.reduce((s, d) => s + d.completed, 0)}</span>
                <span>In-range Tx: {transactions.filter((t) => isDateWithinRange(t.transactionDate, rangeStart, today)).length}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Customize Dashboard Widgets Modal */}
      <Modal open={widgetModal} onClose={() => setWidgetModal(false)} title="Customize Executive Overview">
        <p className="text-xs text-slate-500 mb-4">
          Toggle which financial and productivity sections appear on your main dashboard.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(Object.keys(settings.dashboardWidgets) as Array<keyof AppSettings['dashboardWidgets']>).map((key) => (
            <label
              key={key}
              className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
            >
              <span className="capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
              <input
                type="checkbox"
                checked={settings.dashboardWidgets[key]}
                onChange={() => void toggleWidget(key)}
              />
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end">
          <Button onClick={() => setWidgetModal(false)}>Done</Button>
        </div>
      </Modal>
    </div>
  );
};
