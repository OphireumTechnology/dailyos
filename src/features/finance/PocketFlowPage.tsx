import React, { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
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
import { Button, PageHeader } from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import { buildCategoryBreakdown, buildMonthlyCashflowSeries } from '../../services/analyticsService';
import { calculateAllAccountBalances, calculateFinancialSummary } from '../../services/financeService';
import { useUIStore } from '../../stores/uiStore';
import { fromMinorUnits, toMinorUnits } from '../../utilities/currency';
import { formatDisplayDate } from '../../utilities/dates';

export const PocketFlowPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const openQuickAction = useUIStore((s) => s.openQuickAction);

  const accounts = useLiveQuery(() => db.accounts.toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];

  const summary = useMemo(
    () => calculateFinancialSummary(accounts, transactions, settings),
    [accounts, transactions, settings]
  );

  const accountBalances = useMemo(
    () => calculateAllAccountBalances(accounts.filter((a) => !a.archived), transactions),
    [accounts, transactions]
  );

  const cashflowSeries = useMemo(
    () =>
      buildMonthlyCashflowSeries(transactions, settings, 6).map((p) => ({
        name: p.monthLabel,
        Income: fromMinorUnits(p.incomeMinor, settings.currency),
        Expenses: fromMinorUnits(p.expenseMinor, settings.currency),
      })),
    [transactions, settings]
  );

  const categoryBreakdown = useMemo(
    () =>
      buildCategoryBreakdown(
        transactions,
        categories,
        summary.monthRange.startDate,
        summary.monthRange.endDate,
        'expense'
      ),
    [transactions, categories, summary.monthRange]
  );

  const recentTx = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 8),
    [transactions]
  );

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const formatMajorChart = (value: number) => fmt(toMinorUnits(String(value), settings.currency));
  const formatMinorChart = (value: number) => fmt(Math.round(value));
  const incomeTargetPct =
    settings.monthlyIncomeTargetMinor > 0
      ? Math.min(100, Math.round((summary.monthlyIncomeMinor / settings.monthlyIncomeTargetMinor) * 100))
      : 0;
  const expenseRatioPct =
    summary.monthlyIncomeMinor > 0
      ? Math.min(100, Math.round((summary.monthlyExpenseMinor / summary.monthlyIncomeMinor) * 100))
      : summary.monthlyExpenseMinor > 0
      ? 100
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="PocketFlow Finance"
        description={`Financial period: ${summary.monthRange.label} (${summary.monthRange.startDate} to ${summary.monthRange.endDate})`}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => openQuickAction('smart_entry')}>
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              Smart Entry
            </Button>
            <Button size="sm" variant="secondary" onClick={() => openQuickAction('transfer')}>
              <ArrowLeftRight className="w-4 h-4" />
              Transfer
            </Button>
            <Button size="sm" variant="secondary" onClick={() => openQuickAction('income')}>
              <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
              Income
            </Button>
            <Button size="sm" onClick={() => openQuickAction('expense')}>
              <Plus className="w-4 h-4" />
              Expense
            </Button>
          </>
        }
      />

      {/* Modern Financial Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Available Balance</span>
            <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#151F33] text-slate-600 dark:text-slate-300 flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white">
            {fmt(summary.totalAvailableBalanceMinor)}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>Net Worth</span>
            <span className="font-medium text-slate-700 dark:text-slate-200">{fmt(summary.netWorthMinor)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly Income</span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ArrowDownLeft className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400">
            {fmt(summary.monthlyIncomeMinor)}
          </div>
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>Target: {fmt(settings.monthlyIncomeTargetMinor)}</span>
              <span>{incomeTargetPct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${incomeTargetPct}%` }} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly Expenses</span>
            <span className="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums tracking-tight text-red-600 dark:text-red-400">
            {fmt(summary.monthlyExpenseMinor)}
          </div>
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>Today: {fmt(summary.todayExpenseMinor)}</span>
              <span>{expenseRatioPct}% of inc.</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${expenseRatioPct > 85 ? 'bg-red-500' : 'bg-amber-500'}`}
                style={{ width: `${expenseRatioPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Net Savings</span>
            <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center">
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div
            className={`mt-2.5 text-2xl font-bold font-mono tabular-nums tracking-tight ${
              summary.netSavingsMinor >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {fmt(summary.netSavingsMinor)}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>Savings Rate</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {summary.savingsRatePercent === null ? 'N/A' : `${summary.savingsRatePercent}%`}
            </span>
          </div>
        </div>
      </div>

      {/* Accounts Strip */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Active Accounts</h2>
          <Link to="/accounts" className="text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline">
            Manage Accounts →
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {accountBalances.map((acc) => (
            <div
              key={acc.id}
              className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-[#151F33]/50 hover:border-slate-300 dark:hover:border-slate-700 transition-colors px-4 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                  {acc.name}
                </span>
                <span
                  className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${acc.color}18` }}
                >
                  <Wallet className="w-3.5 h-3.5" style={{ color: acc.color }} />
                </span>
              </div>
              <div
                className={`mt-2 text-base font-bold font-mono tabular-nums ${
                  acc.currentBalanceMinor < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-50'
                }`}
              >
                {fmt(acc.currentBalanceMinor)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 capitalize">
                {acc.type.replace('_', ' ')}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              6-Month Income vs Expenses ({settings.currency})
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
          <div className="h-64 w-full">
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

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Spending by Category
          </h2>
          {categoryBreakdown.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              No posted expenses this financial month.
            </div>
          ) : (
            <>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown.slice(0, 6)}
                      dataKey="amountMinor"
                      nameKey="name"
                      innerRadius={46}
                      outerRadius={70}
                      paddingAngle={2}
                      strokeWidth={0}
                      animationDuration={450}
                    >
                      {categoryBreakdown.slice(0, 6).map((entry) => (
                        <Cell key={entry.categoryId} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<FinancialChartTooltip formatValue={formatMinorChart} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-2.5">
                {categoryBreakdown.slice(0, 5).map((cat) => (
                  <div key={cat.categoryId}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: cat.color }} />
                        <span className="truncate text-slate-700 dark:text-slate-200 font-medium">{cat.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                        {fmt(cat.amountMinor)} · {cat.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(4, cat.percent)}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Recent Ledger */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Transactions</h2>
          <Link to="/transactions" className="text-xs font-medium text-[#2563EB] hover:underline">
            View Full Ledger →
          </Link>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {recentTx.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No transactions yet. Add your first income, expense, or try Smart Entry.
            </div>
          ) : (
            recentTx.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      tx.type === 'income'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600'
                        : tx.type === 'expense'
                        ? 'bg-red-50 dark:bg-red-950/40 text-red-600'
                        : 'bg-blue-50 dark:bg-blue-950/40 text-blue-600'
                    }`}
                  >
                    {tx.type === 'income' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : tx.type === 'expense' ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowLeftRight className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {tx.description}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {formatDisplayDate(tx.transactionDate, settings.locale)} ·{' '}
                      {tx.type === 'transfer'
                        ? `${accMap.get(tx.accountId) || 'Account'} → ${accMap.get(tx.destinationAccountId || '') || 'Account'}`
                        : `${catMap.get(tx.categoryId || '') || 'Uncategorized'} · ${accMap.get(tx.accountId) || 'Account'}`}
                      {tx.status !== 'posted' && ` · ${tx.status.toUpperCase()}`}
                    </div>
                  </div>
                </div>
                <div
                  className={`text-sm font-semibold font-mono tabular-nums shrink-0 ${
                    tx.type === 'income'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : tx.type === 'expense'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-blue-600 dark:text-blue-400'
                  }`}
                >
                  {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                  {fmt(tx.amountMinor)}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
