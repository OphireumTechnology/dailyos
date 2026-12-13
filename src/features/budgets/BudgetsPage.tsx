import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit2, PieChart, Plus, Trash2 } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  calculateBudgetStatus,
  deleteBudget,
  saveBudget,
} from '../../services/budgetSavingsRecurringService';
import { useUIStore } from '../../stores/uiStore';
import type { Budget, BudgetPeriod } from '../../types/database';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { getTodayBusinessDate } from '../../utilities/dates';

export const BudgetsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const pushToast = useUIStore((s) => s.pushToast);

  const budgets = useLiveQuery(() => db.budgets.toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.filter((c) => c.kind === 'expense' && !c.archived).toArray(), [db]) ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [period, setPeriod] = useState<BudgetPeriod>('monthly');
  const [categoryId, setCategoryId] = useState('');
  const [startDate, setStartDate] = useState(() => getTodayBusinessDate(settings.timezone));
  const [endDate, setEndDate] = useState(() => getTodayBusinessDate(settings.timezone));
  const [warningThreshold, setWarningThreshold] = useState(70);
  const [criticalThreshold, setCriticalThreshold] = useState(90);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const statuses = useMemo(
    () => budgets.map((b) => calculateBudgetStatus(b, transactions, settings)),
    [budgets, transactions, settings]
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setAmountStr('');
    setPeriod('monthly');
    setCategoryId('');
    setWarningThreshold(70);
    setCriticalThreshold(90);
    setModalOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setName(b.name);
    setAmountStr(formatInputAmount(b.amountMinor, settings.currency));
    setPeriod(b.period);
    setCategoryId(b.categoryId || '');
    setStartDate(b.startDate || getTodayBusinessDate(settings.timezone));
    setEndDate(b.endDate || getTodayBusinessDate(settings.timezone));
    setWarningThreshold(b.warningThreshold);
    setCriticalThreshold(b.criticalThreshold);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amountMinor = toMinorUnits(amountStr, settings.currency);
      await saveBudget(db, {
        id: editing?.id,
        name: name.trim(),
        amountMinor,
        period,
        categoryId: categoryId || undefined,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        warningThreshold,
        criticalThreshold,
        active: true,
      });
      pushToast({ title: editing ? 'Budget updated' : 'Budget created', variant: 'success' });
      setModalOpen(false);
    } catch (err) {
      pushToast({
        title: 'Unable to save budget',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  const barColors = {
    green: 'bg-emerald-500',
    yellow: 'bg-amber-400',
    orange: 'bg-orange-500',
    red: 'bg-red-600',
  };

  const statusLabels = {
    green: 'Healthy (< 70%)',
    yellow: 'Watch (70%–89%)',
    orange: 'Critical (90%–99%)',
    red: 'Exceeded (100%+)',
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budget Management"
        description="Real-time spending ceilings using posted expenses only. Transfers and cancelled entries are excluded."
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="w-4 h-4" />
            Create Budget
          </Button>
        }
      />

      {statuses.length === 0 ? (
        <EmptyState
          icon={<PieChart className="w-5 h-5" />}
          title="No budgets configured yet"
          description="Set daily, weekly, monthly, or category-specific spending limits to receive threshold alerts."
          action={<Button onClick={openNew}>Create First Budget</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {statuses.map((st) => (
            <div
              key={st.budget.id}
              className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {st.budget.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                    {st.budget.period} · {st.budget.categoryId ? catMap.get(st.budget.categoryId) || 'Category' : 'All Expense Categories'} · {st.rangeStart} to {st.rangeEnd}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(st.budget)}
                    className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    aria-label={`Edit ${st.budget.name}`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteId(st.budget.id)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label={`Delete ${st.budget.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2">
                <div className="font-mono tabular-nums">
                  <span className="text-xl font-bold text-slate-900 dark:text-white">
                    {fmt(st.spentMinor)}
                  </span>
                  <span className="text-xs text-slate-500 ml-1.5">
                    of {fmt(st.allocatedMinor)}
                  </span>
                </div>
                <span
                  className={`text-xs font-semibold font-mono tabular-nums ${
                    st.health === 'red'
                      ? 'text-red-600 dark:text-red-400'
                      : st.health === 'orange'
                      ? 'text-orange-600'
                      : st.health === 'yellow'
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {st.percentUsed}% · {statusLabels[st.health]}
                </span>
              </div>

              <div className="mt-2.5 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barColors[st.health]}`}
                  style={{ width: `${Math.min(100, st.percentUsed)}%` }}
                />
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-slate-400">Remaining</div>
                  <div
                    className={`font-mono font-semibold tabular-nums mt-0.5 ${
                      st.remainingMinor < 0 ? 'text-red-600' : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {fmt(st.remainingMinor)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Days Left</div>
                  <div className="font-mono font-semibold tabular-nums mt-0.5 text-slate-800 dark:text-slate-100">
                    {st.daysRemaining}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Daily Allowance</div>
                  <div className="font-mono font-semibold tabular-nums mt-0.5 text-slate-800 dark:text-slate-100">
                    {fmt(st.suggestedDailyAllowanceMinor)}
                  </div>
                </div>
              </div>

              {st.projectedPendingMinor > 0 && (
                <div className="mt-2.5 text-xs text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                  Projected with pending: {fmt(st.spentMinor + st.projectedPendingMinor)} ({st.projectedPercent}%)
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Budget' : 'Create Budget'}>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <FieldLabel required>Budget Name</FieldLabel>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Food & Dining Monthly" required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Allocated Amount ({settings.currency})</FieldLabel>
              <Input type="number" step="0.01" min="0.01" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} required className="font-mono tabular-nums" />
            </div>
            <div>
              <FieldLabel>Period</FieldLabel>
              <Select value={period} onChange={(e) => setPeriod(e.target.value as BudgetPeriod)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom Date Range</option>
              </Select>
            </div>
          </div>

          {period === 'custom' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <FieldLabel>Start Date</FieldLabel>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <FieldLabel>End Date</FieldLabel>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>
          )}

          <div>
            <FieldLabel>Category Scope</FieldLabel>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">All Expense Categories (Overall)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel>Warning Threshold (%)</FieldLabel>
              <Input type="number" min={10} max={99} value={warningThreshold} onChange={(e) => setWarningThreshold(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel>Critical Threshold (%)</FieldLabel>
              <Input type="number" min={20} max={100} value={criticalThreshold} onChange={(e) => setCriticalThreshold(Number(e.target.value))} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Budget'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) {
            await deleteBudget(db, deleteId);
            pushToast({ title: 'Budget deleted', variant: 'info' });
          }
        }}
        title="Delete Budget"
        message="Remove this budget ceiling? Your underlying transactions will remain intact."
        confirmLabel="Delete"
      />
    </div>
  );
};
