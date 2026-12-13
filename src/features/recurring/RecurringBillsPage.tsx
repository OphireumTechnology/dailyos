import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Edit2, Pause, Play, Plus, Repeat, SkipForward, XCircle } from 'lucide-react';
import {
  Button,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  markRecurringOccurrencePaid,
  saveRecurringTransaction,
  skipRecurringOccurrence,
} from '../../services/budgetSavingsRecurringService';
import { useUIStore } from '../../stores/uiStore';
import type { RecurrenceFrequency, RecurringTransaction } from '../../types/database';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { formatDisplayDate, getTodayBusinessDate } from '../../utilities/dates';

export const RecurringBillsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const pushToast = useUIStore((s) => s.pushToast);

  const recurring = useLiveQuery(() => db.recurringTransactions.toArray(), [db]) ?? [];
  const occurrences =
    useLiveQuery(async () => {
      const list = await db.recurringOccurrences.toArray();
      return list
        .sort((a, b) => (b.processedAt || b.occurrenceDate).localeCompare(a.processedAt || a.occurrenceDate))
        .slice(0, 20);
    }, [db]) ?? [];
  const accounts = useLiveQuery(() => db.accounts.filter((a) => !a.archived).toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.archived).toArray(), [db]) ?? [];

  const today = getTodayBusinessDate(settings.timezone);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<RecurringTransaction | null>(null);
  const [name, setName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [reminderDays, setReminderDays] = useState(3);
  const [autoPost, setAutoPost] = useState(false);

  const activeList = recurring
    .filter((r) => r.status !== 'cancelled')
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  const overdueList = activeList.filter((r) => r.status === 'active' && r.nextDueDate < today);

  const openNew = () => {
    setEditingRec(null);
    setName('');
    setAmountStr('');
    setType('expense');
    setAccountId(accounts[0]?.id ?? '');
    setCategoryId(categories.find((c) => c.kind === 'expense')?.id ?? '');
    setStartDate(today);
    setFrequency('monthly');
    setReminderDays(3);
    setAutoPost(false);
    setModalOpen(true);
  };

  const openEdit = (rec: RecurringTransaction) => {
    setEditingRec(rec);
    setName(rec.name);
    setAmountStr(formatInputAmount(rec.amountMinor, rec.currency));
    setType(rec.type);
    setAccountId(rec.accountId);
    setCategoryId(rec.categoryId);
    setStartDate(rec.nextDueDate);
    setFrequency(rec.frequency);
    setReminderDays(rec.reminderDays);
    setAutoPost(rec.autoPost);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amountMinor = toMinorUnits(amountStr, settings.currency);
      await saveRecurringTransaction(db, {
        id: editingRec?.id,
        name: name.trim(),
        amountMinor,
        currency: settings.currency,
        type,
        accountId,
        categoryId,
        startDate: editingRec?.startDate ?? startDate,
        nextDueDate: startDate,
        frequency,
        reminderDays,
        autoPost,
        status: editingRec?.status ?? 'active',
      });
      pushToast({ title: editingRec ? 'Recurring schedule updated' : 'Recurring schedule saved', variant: 'success' });
      setModalOpen(false);
    } catch (err) {
      pushToast({
        title: 'Unable to save schedule',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  const handleMarkPaid = async (rec: RecurringTransaction) => {
    const res = await markRecurringOccurrencePaid(db, rec.id, rec.nextDueDate);
    pushToast({
      title: res.alreadyProcessed ? 'Already recorded' : `Posted "${rec.name}"`,
      description: res.alreadyProcessed
        ? 'Duplicate protection prevented posting twice.'
        : `Created transaction for ${rec.nextDueDate} and advanced next due date.`,
      variant: res.alreadyProcessed ? 'info' : 'success',
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recurring Bills & Schedules"
        description={`${activeList.length} active schedules · ${overdueList.length} overdue. Unique occurrence keys prevent duplicate posting.`}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="w-4 h-4" />
            Add Schedule
          </Button>
        }
      />

      {activeList.length === 0 ? (
        <EmptyState
          icon={<Repeat className="w-5 h-5" />}
          title="No recurring bills or income schedules"
          description="Schedule Meralco, PLDT Fiber, rent, subscriptions, or salary credits with review-before-posting safety."
          action={<Button onClick={openNew}>Create First Schedule</Button>}
        />
      ) : (
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] divide-y divide-slate-100 dark:divide-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {activeList.map((rec) => {
            const isOverdue = rec.status === 'active' && rec.nextDueDate < today;
            return (
              <div
                key={rec.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {rec.name}
                    </span>
                    {isOverdue && (
                      <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                        · Overdue
                      </span>
                    )}
                    {rec.status === 'paused' && (
                      <span className="text-xs font-medium text-amber-600">· Paused</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                    {rec.frequency} · Next due {formatDisplayDate(rec.nextDueDate, settings.locale)} ·{' '}
                    {catMap.get(rec.categoryId) || 'Category'} · {accMap.get(rec.accountId) || 'Account'}
                    {rec.autoPost ? ' · Auto-post enabled' : ' · Review before posting'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-mono font-bold tabular-nums mr-2 ${
                      rec.type === 'income' ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {rec.type === 'income' ? '+' : '-'}
                    {fmt(rec.amountMinor)}
                  </span>
                  {rec.status === 'active' && (
                    <>
                      <Button size="sm" onClick={() => void handleMarkPaid(rec)}>
                        <Check className="w-3.5 h-3.5" />
                        Mark Paid
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await skipRecurringOccurrence(db, rec.id);
                          pushToast({ title: 'Occurrence skipped', variant: 'info' });
                        }}
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Skip
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEdit(rec)}
                    title="Edit schedule"
                    aria-label={`Edit ${rec.name}`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const nextStatus = rec.status === 'paused' ? 'active' : 'paused';
                      await db.recurringTransactions.update(rec.id, {
                        status: nextStatus,
                        updatedAt: new Date().toISOString(),
                      });
                      pushToast({ title: `Schedule ${nextStatus}`, variant: 'info' });
                    }}
                    title={rec.status === 'paused' ? 'Resume' : 'Pause'}
                  >
                    {rec.status === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await db.recurringTransactions.update(rec.id, {
                        status: 'cancelled',
                        updatedAt: new Date().toISOString(),
                      });
                      pushToast({ title: 'Schedule cancelled', variant: 'info' });
                    }}
                    title="Cancel schedule"
                  >
                    <XCircle className="w-3.5 h-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {occurrences.length > 0 && (
        <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Recent Payment &amp; Skip History
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {occurrences.map((o) => {
              const parent = recurring.find((r) => r.id === o.recurrenceId);
              return (
                <div key={o.id} className="py-2 flex items-center justify-between">
                  <span className="text-slate-700 dark:text-slate-300">
                    {parent?.name || o.recurrenceId} · Due {o.occurrenceDate}
                  </span>
                  <span className={`font-mono uppercase ${o.status === 'paid' ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {o.status}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingRec ? 'Edit Recurring Schedule' : 'New Recurring Schedule'}>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel required>Schedule Name</FieldLabel>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Meralco Electricity Bill" required />
            </div>
            <div>
              <FieldLabel>Type</FieldLabel>
              <Select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as 'expense' | 'income';
                  setType(next);
                  const first = categories.find((c) => c.kind === next);
                  if (first) setCategoryId(first.id);
                }}
              >
                <option value="expense">Expense / Bill</option>
                <option value="income">Recurring Income</option>
              </Select>
            </div>
            <div>
              <FieldLabel required>Amount ({settings.currency})</FieldLabel>
              <Input type="number" step="0.01" min="0.01" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} required className="font-mono" />
            </div>
            <div>
              <FieldLabel>Account</FieldLabel>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Category</FieldLabel>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {categories.filter((c) => c.kind === type).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Frequency</FieldLabel>
              <Select value={frequency} onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Every Two Weeks</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annually">Annually</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Start / First Due Date</FieldLabel>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div>
              <FieldLabel>Reminder Days Before Due</FieldLabel>
              <Input type="number" min={0} max={30} value={reminderDays} onChange={(e) => setReminderDays(Number(e.target.value))} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={autoPost} onChange={(e) => setAutoPost(e.target.checked)} />
            <span>Automatically post on due date when app opens (default: review manually)</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Schedule</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
