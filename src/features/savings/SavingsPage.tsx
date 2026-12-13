import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Archive, ArrowDownCircle, ArrowUpCircle, Edit2, PiggyBank, Plus, RotateCcw } from 'lucide-react';
import { CircularProgressRing } from '../../components/ui/DataVisuals';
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
  addSavingsContribution,
  calculateSavingsGoalProgress,
  saveSavingsGoal,
} from '../../services/budgetSavingsRecurringService';
import { calculateAllAccountBalances } from '../../services/financeService';
import { useUIStore } from '../../stores/uiStore';
import type { SavingsGoal } from '../../types/database';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { formatDisplayDate, getTodayBusinessDate } from '../../utilities/dates';

export const SavingsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const pushToast = useUIStore((s) => s.pushToast);

  const goals = useLiveQuery(() => db.savingsGoals.toArray(), [db]) ?? [];
  const contributions = useLiveQuery(() => db.savingsContributions.toArray(), [db]) ?? [];
  const accounts = useLiveQuery(() => db.accounts.filter((a) => !a.archived).toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];

  const accountBalances = useMemo(
    () => new Map(calculateAllAccountBalances(accounts, transactions).map((a) => [a.id, a])),
    [accounts, transactions]
  );

  const [showArchived, setShowArchived] = useState(false);

  const goalProgress = useMemo(
    () =>
      goals
        .filter((g) => (showArchived ? g.status === 'archived' : g.status !== 'archived'))
        .map((g) => calculateSavingsGoalProgress(g, contributions)),
    [goals, contributions, showArchived]
  );

  // Guard against over-allocating a shared linked account
  const overAllocatedWarnings = useMemo(() => {
    const byAcc = new Map<string, number>();
    for (const gp of goalProgress) {
      if (!gp.goal.linkedAccountId) continue;
      byAcc.set(gp.goal.linkedAccountId, (byAcc.get(gp.goal.linkedAccountId) ?? 0) + gp.savedMinor);
    }
    const warns: string[] = [];
    for (const [accId, allocated] of byAcc.entries()) {
      const acc = accountBalances.get(accId);
      if (acc && allocated > acc.currentBalanceMinor) {
        warns.push(
          `${acc.name} has ${fmt(allocated)} allocated across savings goals, exceeding its actual balance of ${fmt(acc.currentBalanceMinor)}.`
        );
      }
    }
    return warns;
  }, [goalProgress, accountBalances, fmt]);

  const [goalModal, setGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [name, setName] = useState('');
  const [targetStr, setTargetStr] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [linkedAccountId, setLinkedAccountId] = useState('');
  const [color, setColor] = useState('#10B981');
  const [description, setDescription] = useState('');

  // Contribution / Withdrawal modal
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribType, setContribType] = useState<'contribution' | 'withdrawal'>('contribution');
  const [contribMode, setContribMode] = useState<'manual_allocation' | 'linked_transfer'>('manual_allocation');
  const [contribAmountStr, setContribAmountStr] = useState('');
  const [contribSourceAcc, setContribSourceAcc] = useState('');
  const [contribNotes, setContribNotes] = useState('');

  const openNewGoal = () => {
    setEditingGoal(null);
    setName('');
    setTargetStr('');
    setTargetDate('');
    setLinkedAccountId(accounts.find((a) => a.type === 'savings')?.id ?? accounts[0]?.id ?? '');
    setColor('#10B981');
    setDescription('');
    setGoalModal(true);
  };

  const openEditGoal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setName(g.name);
    setTargetStr(formatInputAmount(g.targetAmountMinor, settings.currency));
    setTargetDate(g.targetDate || '');
    setLinkedAccountId(g.linkedAccountId || '');
    setColor(g.color);
    setDescription(g.description || '');
    setGoalModal(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const targetAmountMinor = toMinorUnits(targetStr, settings.currency);
      await saveSavingsGoal(db, {
        id: editingGoal?.id,
        name: name.trim(),
        targetAmountMinor,
        targetDate: targetDate || undefined,
        linkedAccountId: linkedAccountId || undefined,
        icon: 'PiggyBank',
        color,
        description: description.trim() || undefined,
        status: editingGoal?.status ?? 'active',
      });
      pushToast({ title: editingGoal ? 'Savings goal updated' : 'Savings goal created', variant: 'success' });
      setGoalModal(false);
    } catch (err) {
      pushToast({
        title: 'Unable to save goal',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  const handleSaveContrib = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    try {
      const amountMinor = toMinorUnits(contribAmountStr, settings.currency);
      await addSavingsContribution(db, {
        goalId: contribGoal.id,
        amountMinor,
        type: contribType,
        mode: contribMode,
        sourceAccountId: contribMode === 'linked_transfer' ? contribSourceAcc : undefined,
        contributionDate: getTodayBusinessDate(settings.timezone),
        currency: settings.currency,
        notes: contribNotes.trim() || undefined,
      });
      pushToast({
        title: contribType === 'contribution' ? 'Contribution added' : 'Withdrawal recorded',
        variant: 'success',
      });
      setContribGoal(null);
      setContribAmountStr('');
      setContribNotes('');
    } catch (err) {
      pushToast({
        title: 'Unable to record contribution',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Savings Goals"
        description="Track Emergency Funds, equipment upgrades, and long-term milestones without double-counting available balances."
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setShowArchived((v) => !v)}>
              <Archive className="w-4 h-4" />
              {showArchived ? 'View Active' : 'View Archived'}
            </Button>
            <Button size="sm" onClick={openNewGoal}>
              <Plus className="w-4 h-4" />
              New Goal
            </Button>
          </>
        }
      />

      {overAllocatedWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-1 text-xs text-amber-900 dark:text-amber-200">
          {overAllocatedWarnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {goalProgress.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="w-5 h-5" />}
          title="No active savings goals"
          description="Create an Emergency Fund, New Laptop, or Vacation goal and link contributions to your accounts."
          action={<Button onClick={openNewGoal}>Create First Savings Goal</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goalProgress.map((gp) => {
            const linkedAcc = gp.goal.linkedAccountId ? accountBalances.get(gp.goal.linkedAccountId) : undefined;
            const goalHistory = contributions
              .filter((c) => c.goalId === gp.goal.id)
              .sort((a, b) => b.contributionDate.localeCompare(a.contributionDate))
              .slice(0, 3);

            return (
              <div
                key={gp.goal.id}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {gp.goal.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {linkedAcc ? `Linked: ${linkedAcc.name}` : 'Manual Allocation'}
                        {gp.goal.targetDate && ` · Target ${formatDisplayDate(gp.goal.targetDate, settings.locale)}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditGoal(gp.goal)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        title="Edit goal"
                        aria-label={`Edit ${gp.goal.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextStatus = gp.goal.status === 'archived' ? 'active' : 'archived';
                          await db.savingsGoals.update(gp.goal.id, {
                            status: nextStatus,
                            updatedAt: new Date().toISOString(),
                          });
                          pushToast({
                            title: nextStatus === 'archived' ? 'Savings goal archived' : 'Savings goal restored',
                            variant: 'info',
                          });
                        }}
                        className="p-1.5 rounded-md text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer transition-colors"
                        title={gp.goal.status === 'archived' ? 'Restore goal' : 'Archive goal'}
                        aria-label={`${gp.goal.status === 'archived' ? 'Restore' : 'Archive'} ${gp.goal.name}`}
                      >
                        {gp.goal.status === 'archived' ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Circular Savings Progress Ring + Key Balances */}
                  <div className="mt-4 flex items-center gap-4">
                    <CircularProgressRing
                      percent={gp.percentComplete}
                      size={78}
                      strokeWidth={6.5}
                      color={gp.goal.color}
                      label={`${gp.percentComplete}%`}
                      sublabel="saved"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="font-mono tabular-nums">
                        <div className="text-xl font-bold text-slate-900 dark:text-white truncate">
                          {fmt(gp.savedMinor)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          of {fmt(gp.goal.targetAmountMinor)} goal
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="truncate">
                          <span className="text-slate-400 block text-[10px] font-sans">Remaining</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{fmt(gp.remainingMinor)}</span>
                        </div>
                        <div className="truncate">
                          <span className="text-slate-400 block text-[10px] font-sans">Est. Monthly</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {gp.estimatedMonthlyRequiredMinor !== null
                              ? fmt(gp.estimatedMonthlyRequiredMinor)
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {goalHistory.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      {goalHistory.map((h) => (
                        <div key={h.id} className="flex justify-between text-xs text-slate-500">
                          <span className="truncate">{h.contributionDate} · {h.notes || h.mode.replace('_', ' ')}</span>
                          <span className={`font-mono ${h.type === 'withdrawal' ? 'text-red-500' : 'text-emerald-600'}`}>
                            {h.type === 'withdrawal' ? '-' : '+'}{fmt(h.amountMinor)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setContribGoal(gp.goal);
                      setContribType('contribution');
                      setContribSourceAcc(accounts.find((a) => a.id !== gp.goal.linkedAccountId)?.id ?? accounts[0]?.id ?? '');
                    }}
                    className="flex-1"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    Contribute
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setContribGoal(gp.goal);
                      setContribType('withdrawal');
                      setContribSourceAcc(accounts.find((a) => a.id !== gp.goal.linkedAccountId)?.id ?? accounts[0]?.id ?? '');
                    }}
                  >
                    <ArrowDownCircle className="w-3.5 h-3.5" />
                    Withdraw
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Goal Create/Edit Modal */}
      <Modal open={goalModal} onClose={() => setGoalModal(false)} title={editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}>
        <form onSubmit={(e) => void handleSaveGoal(e)} className="space-y-4">
          <div>
            <FieldLabel required>Goal Name</FieldLabel>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Emergency Fund" required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Target Amount ({settings.currency})</FieldLabel>
              <Input type="number" step="0.01" min="0.01" value={targetStr} onChange={(e) => setTargetStr(e.target.value)} required className="font-mono" />
            </div>
            <div>
              <FieldLabel>Target Date</FieldLabel>
              <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Linked Savings Account</FieldLabel>
              <Select value={linkedAccountId} onChange={(e) => setLinkedAccountId(e.target.value)}>
                <option value="">None (Manual tracking)</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Color</FieldLabel>
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 p-1" />
            </div>
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Goal notes..." />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setGoalModal(false)}>Cancel</Button>
            <Button type="submit">{editingGoal ? 'Save Changes' : 'Create Goal'}</Button>
          </div>
        </form>
      </Modal>

      {/* Contribution / Withdrawal Modal */}
      <Modal
        open={!!contribGoal}
        onClose={() => setContribGoal(null)}
        title={contribGoal ? `${contribType === 'contribution' ? 'Add Contribution' : 'Withdraw'} — ${contribGoal.name}` : ''}
      >
        <form onSubmit={(e) => void handleSaveContrib(e)} className="space-y-4">
          <div>
            <FieldLabel required>Amount ({settings.currency})</FieldLabel>
            <Input type="number" step="0.01" min="0.01" value={contribAmountStr} onChange={(e) => setContribAmountStr(e.target.value)} required className="font-mono" autoFocus />
          </div>
          <div>
            <FieldLabel>Accounting Mode</FieldLabel>
            <Select value={contribMode} onChange={(e) => setContribMode(e.target.value as typeof contribMode)}>
              <option value="manual_allocation">Manual Balance Allocation (No new transfer)</option>
              <option value="linked_transfer" disabled={!contribGoal?.linkedAccountId}>
                Create Linked Account Transfer (Counted once)
              </option>
            </Select>
          </div>
          {contribMode === 'linked_transfer' && (
            <div>
              <FieldLabel>
                {contribType === 'contribution' ? 'Transfer From Account' : 'Transfer Back To Account'}
              </FieldLabel>
              <Select value={contribSourceAcc} onChange={(e) => setContribSourceAcc(e.target.value)}>
                {accounts
                  .filter((a) => a.id !== contribGoal?.linkedAccountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
              </Select>
            </div>
          )}
          <div>
            <FieldLabel>Notes</FieldLabel>
            <Input value={contribNotes} onChange={(e) => setContribNotes(e.target.value)} placeholder="Optional memo..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setContribGoal(null)}>Cancel</Button>
            <Button type="submit">Confirm</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
