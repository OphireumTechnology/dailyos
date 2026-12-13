import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  Edit2,
  Landmark,
  Plus,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  Button,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  archiveAccount,
  calculateAllAccountBalances,
  createAccount,
  createCategory,
  deleteOrReassignCategory,
  reactivateAccount,
  updateAccount,
  type AccountWithBalance,
} from '../../services/financeService';
import { useUIStore } from '../../stores/uiStore';
import type { AccountType, FinancialCategory } from '../../types/database';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { formatDisplayDate } from '../../utilities/dates';

export const AccountsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const pushToast = useUIStore((s) => s.pushToast);

  const accounts = useLiveQuery(() => db.accounts.toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), [db]) ?? [];

  const balances = useMemo(
    () => calculateAllAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const activeAccounts = balances.filter((a) => !a.archived);
  const archivedAccounts = balances.filter((a) => a.archived);

  const [tab, setTab] = useState<'accounts' | 'categories'>('accounts');
  const [accountModal, setAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountWithBalance | null>(null);
  const [historyAccount, setHistoryAccount] = useState<AccountWithBalance | null>(null);

  // Account form state
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [openingStr, setOpeningStr] = useState('0');
  const [color, setColor] = useState('#2563EB');
  const [description, setDescription] = useState('');
  const [includeAvailable, setIncludeAvailable] = useState(true);

  // Category form state
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<'expense' | 'income'>('expense');
  const [catColor, setCatColor] = useState('#2563EB');
  const [reassignTarget, setReassignTarget] = useState<FinancialCategory | null>(null);
  const [reassignToId, setReassignToId] = useState('');

  const openNewAccount = () => {
    setEditingAccount(null);
    setName('');
    setType('bank');
    setOpeningStr('0');
    setColor('#2563EB');
    setDescription('');
    setIncludeAvailable(true);
    setAccountModal(true);
  };

  const openEditAccount = (acc: AccountWithBalance) => {
    setEditingAccount(acc);
    setName(acc.name);
    setType(acc.type);
    setOpeningStr(formatInputAmount(acc.openingBalanceMinor, settings.currency));
    setColor(acc.color);
    setDescription(acc.description || '');
    setIncludeAvailable(acc.includeInAvailableBalance);
    setAccountModal(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const openingBalanceMinor = toMinorUnits(openingStr || '0', settings.currency);
      if (editingAccount) {
        await updateAccount(db, editingAccount.id, {
          name: name.trim(),
          type,
          openingBalanceMinor,
          color,
          description: description.trim() || undefined,
          includeInAvailableBalance: includeAvailable,
        });
        pushToast({ title: 'Account updated', variant: 'success' });
      } else {
        await createAccount(db, {
          name: name.trim(),
          type,
          openingBalanceMinor,
          currency: settings.currency,
          color,
          icon: 'Wallet',
          description: description.trim() || undefined,
          includeInAvailableBalance: includeAvailable,
        });
        pushToast({ title: 'Account created', variant: 'success' });
      }
      setAccountModal(false);
    } catch (err) {
      pushToast({
        title: 'Unable to save account',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await createCategory(db, {
      name: catName.trim(),
      kind: catKind,
      color: catColor,
      icon: 'Tag',
    });
    setCatName('');
    pushToast({ title: 'Category added', variant: 'success' });
  };

  const accountHistory = useMemo(() => {
    if (!historyAccount) return [];
    return transactions
      .filter((t) => t.accountId === historyAccount.id || t.destinationAccountId === historyAccount.id)
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
  }, [historyAccount, transactions]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Accounts & Categories"
        description={`Base workspace currency: ${settings.currency}. Archiving preserves full transaction history.`}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => openQuickAction('transfer')}>
              <ArrowLeftRight className="w-4 h-4" />
              Transfer Funds
            </Button>
            <Button size="sm" onClick={openNewAccount}>
              <Plus className="w-4 h-4" />
              New Account
            </Button>
          </>
        }
      />

      {/* Segmented Tabs */}
      <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            tab === 'accounts'
              ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500'
          }`}
        >
          Accounts ({activeAccounts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('categories')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            tab === 'categories'
              ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500'
          }`}
        >
          Categories ({categories.filter((c) => !c.archived).length})
        </button>
      </div>

      {tab === 'accounts' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeAccounts.map((acc) => (
              <div
                key={acc.id}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-5 flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Landmark className="w-4 h-4" style={{ color: acc.color }} />
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {acc.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                        {acc.type.replace('_', ' ')} ·{' '}
                        {acc.includeInAvailableBalance ? 'Included in available' : 'Excluded from available'}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEditAccount(acc)}
                        className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        aria-label={`Edit ${acc.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await archiveAccount(db, acc.id);
                          pushToast({
                            title: `Archived ${acc.name}`,
                            description: 'Historical transactions were preserved.',
                            variant: 'info',
                          });
                        }}
                        className="p-1.5 rounded text-slate-400 hover:text-amber-600 cursor-pointer"
                        aria-label={`Archive ${acc.name}`}
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`mt-4 text-2xl font-bold font-mono tabular-nums ${
                      acc.currentBalanceMinor < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {fmt(acc.currentBalanceMinor)}
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <div>Opening: {fmt(acc.openingBalanceMinor)}</div>
                    <div>In: +{fmt(acc.postedIncomeMinor + acc.postedTransfersInMinor)}</div>
                    <div>Out: -{fmt(acc.postedExpenseMinor + acc.postedTransfersOutMinor)}</div>
                    {acc.pendingNetMinor !== 0 && (
                      <div className="text-amber-600">Pending: {fmt(acc.pendingNetMinor)}</div>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => setHistoryAccount(acc)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    View Account History
                  </button>
                  <span className="text-[11px] text-slate-400">{acc.currency}</span>
                </div>
              </div>
            ))}
          </div>

          {archivedAccounts.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Archived Accounts ({archivedAccounts.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {archivedAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#0B1120]/80 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {acc.name}
                        </div>
                        <div className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                          {fmt(acc.currentBalanceMinor)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await reactivateAccount(db, acc.id);
                          pushToast({ title: `Reactivated ${acc.name}`, variant: 'success' });
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reactivate
                      </Button>
                    </div>
                    {acc.currentBalanceMinor !== 0 && (
                      <div className="mt-2.5 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>Archived account still has a non-zero remaining balance.</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => void handleAddCategory(e)}
            className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-5 space-y-4 h-fit shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Create Custom Category</h2>
            <div>
              <FieldLabel required>Category Name</FieldLabel>
              <Input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="e.g. Pet Care" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Kind</FieldLabel>
                <Select value={catKind} onChange={(e) => setCatKind(e.target.value as 'expense' | 'income')}>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>
              </div>
              <div>
                <FieldLabel>Color</FieldLabel>
                <Input type="color" value={catColor} onChange={(e) => setCatColor(e.target.value)} className="h-10 p-1" />
              </div>
            </div>
            <Button type="submit" className="w-full">
              <Tag className="w-4 h-4" />
              Add Category
            </Button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['expense', 'income'] as const).map((kind) => (
              <div
                key={kind}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white capitalize mb-3">
                  {kind} Categories
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
                  {categories
                    .filter((c) => c.kind === kind && !c.archived)
                    .map((cat) => (
                      <div key={cat.id} className="flex items-center justify-between py-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="truncate text-slate-800 dark:text-slate-200">{cat.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReassignTarget(cat);
                            const alt = categories.find((x) => x.kind === cat.kind && x.id !== cat.id && !x.archived);
                            setReassignToId(alt?.id || '');
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Archive or reassign category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Account Create/Edit Modal */}
      <Modal
        open={accountModal}
        onClose={() => setAccountModal(false)}
        title={editingAccount ? 'Edit Financial Account' : 'Create Financial Account'}
      >
        <form onSubmit={(e) => void handleSaveAccount(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Account Name</FieldLabel>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. BPI Checking" required />
            </div>
            <div>
              <FieldLabel>Account Type</FieldLabel>
              <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
                <option value="digital_wallet">Digital Wallet</option>
                <option value="savings">Savings</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Opening Balance ({settings.currency})</FieldLabel>
              <Input
                type="number"
                step="0.01"
                value={openingStr}
                onChange={(e) => setOpeningStr(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>
            <div>
              <FieldLabel>Accent Color</FieldLabel>
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 p-1" />
            </div>
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional notes" />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAvailable}
              onChange={(e) => setIncludeAvailable(e.target.checked)}
            />
            <span>Include in Total Available Balance</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setAccountModal(false)}>Cancel</Button>
            <Button type="submit">{editingAccount ? 'Save Changes' : 'Create Account'}</Button>
          </div>
        </form>
      </Modal>

      {/* Account History Modal */}
      <Modal
        open={!!historyAccount}
        onClose={() => setHistoryAccount(null)}
        title={historyAccount ? `${historyAccount.name} — Ledger History` : ''}
        maxWidth="xl"
      >
        {historyAccount && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Current Calculated Balance</span>
              <span className="font-mono font-bold text-lg">{fmt(historyAccount.currentBalanceMinor)}</span>
            </div>
            {accountHistory.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No transactions recorded on this account yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {accountHistory.map((tx) => {
                  const isInflow =
                    tx.type === 'income' ||
                    (tx.type === 'transfer' && tx.destinationAccountId === historyAccount.id);
                  return (
                    <div key={tx.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{tx.description}</div>
                        <div className="text-xs text-slate-400">
                          {formatDisplayDate(tx.transactionDate, settings.locale)} · {tx.type} · {tx.status}
                        </div>
                      </div>
                      <div
                        className={`font-mono font-semibold tabular-nums ${
                          isInflow ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {isInflow ? '+' : '-'}
                        {fmt(tx.amountMinor)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Category Safe Delete / Reassign Modal */}
      <Modal
        open={!!reassignTarget}
        onClose={() => setReassignTarget(null)}
        title={reassignTarget ? `Remove "${reassignTarget.name}"` : ''}
        maxWidth="md"
      >
        {reassignTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              To protect financial integrity, referenced categories are never deleted blindly. Choose a replacement category to reassign existing records, or archive it safely.
            </p>
            <div>
              <FieldLabel>Reassign referenced records to</FieldLabel>
              <Select value={reassignToId} onChange={(e) => setReassignToId(e.target.value)}>
                <option value="">Archive instead (keep historical label)</option>
                {categories
                  .filter((c) => c.kind === reassignTarget.kind && c.id !== reassignTarget.id && !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReassignTarget(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={async () => {
                  const res = await deleteOrReassignCategory(
                    db,
                    reassignTarget.id,
                    reassignToId || undefined
                  );
                  pushToast({
                    title: res.archived ? 'Category archived' : 'Category removed',
                    description:
                      res.reassignedCount > 0
                        ? `Reassigned ${res.reassignedCount} linked records.`
                        : undefined,
                    variant: 'info',
                  });
                  setReassignTarget(null);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
