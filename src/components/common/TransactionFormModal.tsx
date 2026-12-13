import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle } from 'lucide-react';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  createTransaction,
  predictResultingAccountBalance,
  updateTransaction,
} from '../../services/financeService';
import { useUIStore } from '../../stores/uiStore';
import type { Transaction, TransactionStatus, TransactionType } from '../../types/database';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { getCurrentTimeHHMM, getTodayBusinessDate } from '../../utilities/dates';
import { Button, FieldLabel, Input, Modal, Select, Textarea } from '../ui/Primitives';

interface TransactionFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultType?: TransactionType;
  editingTransaction?: Transaction | null;
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  open,
  onClose,
  defaultType = 'expense',
  editingTransaction = null,
}) => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const pushToast = useUIStore((s) => s.pushToast);

  const accounts = useLiveQuery(() => db.accounts.filter((a) => !a.archived).toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.archived).toArray(), [db]) ?? [];
  const projects = useLiveQuery(() => db.projects.filter((p) => !p.archived).toArray(), [db]) ?? [];
  const allTransactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];

  const [type, setType] = useState<TransactionType>(defaultType);
  const [status, setStatus] = useState<TransactionStatus>('posted');
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [transactionDate, setTransactionDate] = useState('');
  const [transactionTime, setTransactionTime] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [overdraftWarning, setOverdraftWarning] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredCategories = categories.filter((c) =>
    type === 'income' ? c.kind === 'income' : c.kind === 'expense'
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setOverdraftWarning(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setStatus(editingTransaction.status);
      setAmountStr(formatInputAmount(editingTransaction.amountMinor, settings.currency));
      setAccountId(editingTransaction.accountId);
      setDestinationAccountId(editingTransaction.destinationAccountId || '');
      setCategoryId(editingTransaction.categoryId || '');
      setProjectId(editingTransaction.projectId || '');
      setMerchant(editingTransaction.merchant || '');
      setDescription(editingTransaction.description);
      setPaymentMethod(editingTransaction.paymentMethod || '');
      setTransactionDate(editingTransaction.transactionDate);
      setTransactionTime(editingTransaction.transactionTime || '');
      setTagsText(editingTransaction.tags.join(', '));
      setNotes(editingTransaction.notes || '');
    } else {
      setType(defaultType);
      setStatus('posted');
      setAmountStr('');
      const defAcc =
        accounts.find((a) => a.id === settings.defaultAccountId)?.id ?? accounts[0]?.id ?? '';
      setAccountId(defAcc);
      const secondAcc = accounts.find((a) => a.id !== defAcc)?.id ?? '';
      setDestinationAccountId(secondAcc);
      const defCat =
        defaultType === 'income'
          ? categories.find((c) => c.kind === 'income')?.id ?? ''
          : settings.defaultExpenseCategoryId ??
            categories.find((c) => c.kind === 'expense')?.id ??
            '';
      setCategoryId(defCat);
      setProjectId('');
      setMerchant('');
      setDescription('');
      setPaymentMethod('');
      setTransactionDate(getTodayBusinessDate(settings.timezone));
      setTransactionTime(getCurrentTimeHHMM(settings.timezone));
      setTagsText('');
      setNotes('');
    }
  }, [open, editingTransaction, defaultType, accounts.length, categories.length]);

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    setOverdraftWarning(null);
    if (nextType !== 'transfer') {
      const match = categories.find((c) => c.kind === nextType);
      setCategoryId(match?.id ?? '');
    } else {
      const otherAcc = accounts.find((a) => a.id !== accountId);
      if (otherAcc && destinationAccountId === accountId) {
        setDestinationAccountId(otherAcc.id);
      }
    }
  };

  const executeSave = async (allowOverdraft = false) => {
    setError('');
    try {
      const amountMinor = toMinorUnits(amountStr, settings.currency);
      if (amountMinor <= 0) {
        setError('Enter an amount greater than zero.');
        return;
      }
      if (!accountId) {
        setError('Select an account.');
        return;
      }
      if (type === 'transfer') {
        if (!destinationAccountId || destinationAccountId === accountId) {
          setError('Destination account must be different from source account.');
          return;
        }
      }
      if (!description.trim()) {
        setError('Description is required.');
        return;
      }

      // Check negative balance risk before saving
      const sourceAcc = accounts.find((a) => a.id === accountId);
      if (sourceAcc && !allowOverdraft && (type === 'expense' || type === 'transfer') && status === 'posted') {
        const predicted = predictResultingAccountBalance(sourceAcc, allTransactions, {
          id: editingTransaction?.id,
          type,
          status,
          amountMinor,
          accountId,
          destinationAccountId: type === 'transfer' ? destinationAccountId : undefined,
        });
        if (predicted < 0) {
          setOverdraftWarning(predicted);
          return;
        }
      }

      setSaving(true);
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        type,
        status,
        amountMinor,
        currency: settings.currency,
        accountId,
        destinationAccountId: type === 'transfer' ? destinationAccountId : undefined,
        categoryId: type === 'transfer' ? undefined : categoryId || undefined,
        projectId: projectId || undefined,
        merchant: merchant.trim() || undefined,
        description: description.trim(),
        paymentMethod: paymentMethod.trim() || undefined,
        transactionDate,
        transactionTime: transactionTime || undefined,
        tags,
        notes: notes.trim() || undefined,
      };

      if (editingTransaction) {
        await updateTransaction(db, editingTransaction.id, payload);
        pushToast({ title: 'Transaction updated', variant: 'success' });
      } else {
        await createTransaction(db, payload);
        pushToast({
          title: `${type.charAt(0).toUpperCase() + type.slice(1)} recorded`,
          description: `${description.trim()} (${fmt(amountMinor, { ignorePrivacy: true })})`,
          variant: 'success',
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTransaction ? 'Edit Transaction' : 'New Financial Transaction'}
      subtitle="Stored in exact minor units (centavos). Only posted records affect live balances."
      maxWidth="lg"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void executeSave(false);
        }}
        className="space-y-4"
      >
        {/* Type Segmented Selector */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['expense', 'income', 'transfer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeSwitch(t)}
              className={`py-2 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer ${
                type === t
                  ? t === 'income'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : t === 'expense'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {overdraftWarning !== null && (
          <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold">Negative Account Balance Warning</p>
                <p className="mt-1">
                  This transaction will bring the selected account balance to{' '}
                  <span className="font-mono font-semibold">{fmt(overdraftWarning, { ignorePrivacy: true })}</span>.
                  Do you want to proceed with an intentional overdraft?
                </p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="danger" onClick={() => void executeSave(true)}>
                    Confirm Overdraft &amp; Save
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setOverdraftWarning(null)}>
                    Adjust Amount
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="tx-amount" required>Amount ({settings.currency})</FieldLabel>
            <Input
              id="tx-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amountStr}
              onChange={(e) => {
                setAmountStr(e.target.value);
                setOverdraftWarning(null);
              }}
              placeholder="0.00"
              className="font-mono tabular-nums"
              required
              autoFocus
            />
          </div>
          <div>
            <FieldLabel htmlFor="tx-status">Status</FieldLabel>
            <Select id="tx-status" value={status} onChange={(e) => setStatus(e.target.value as TransactionStatus)}>
              <option value="posted">Posted (Affects Balance)</option>
              <option value="pending">Pending (Projected Only)</option>
              <option value="cancelled">Cancelled (Excluded)</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="tx-acc" required>
              {type === 'transfer' ? 'From Account' : 'Account'}
            </FieldLabel>
            <Select
              id="tx-acc"
              value={accountId}
              onChange={(e) => {
                setAccountId(e.target.value);
                setOverdraftWarning(null);
              }}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>

          {type === 'transfer' ? (
            <div>
              <FieldLabel htmlFor="tx-dest" required>To Destination Account</FieldLabel>
              <Select
                id="tx-dest"
                value={destinationAccountId}
                onChange={(e) => setDestinationAccountId(e.target.value)}
                required
              >
                <option value="">Select destination...</option>
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </Select>
            </div>
          ) : (
            <div>
              <FieldLabel htmlFor="tx-cat">Category</FieldLabel>
              <Select id="tx-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="tx-desc" required>Description</FieldLabel>
            <Input
              id="tx-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={type === 'transfer' ? 'e.g. Monthly savings transfer' : 'e.g. Lunch at Jollibee'}
              required
            />
          </div>

          <div>
            <FieldLabel htmlFor="tx-date" required>Transaction Date</FieldLabel>
            <Input
              id="tx-date"
              type="date"
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="tx-time">Time (Optional)</FieldLabel>
            <Input
              id="tx-time"
              type="time"
              value={transactionTime}
              onChange={(e) => setTransactionTime(e.target.value)}
            />
          </div>

          <div>
            <FieldLabel htmlFor="tx-merchant">Merchant / Payee</FieldLabel>
            <Input
              id="tx-merchant"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="e.g. Meralco, SM Supermarket"
            />
          </div>
          <div>
            <FieldLabel htmlFor="tx-project">Associate Project (Optional)</FieldLabel>
            <Select id="tx-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <FieldLabel htmlFor="tx-method">Payment Method</FieldLabel>
            <Input
              id="tx-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              placeholder="Cash, InstaPay, QR Ph, Card..."
            />
          </div>
          <div>
            <FieldLabel htmlFor="tx-tags">Tags (Comma-separated)</FieldLabel>
            <Input
              id="tx-tags"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="lunch, client, bills"
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel htmlFor="tx-notes">Notes</FieldLabel>
            <Textarea
              id="tx-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional receipt reference or memo..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : editingTransaction ? 'Save Changes' : 'Save Transaction'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
