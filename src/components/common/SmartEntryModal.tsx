import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Check, Sparkles, Trash2 } from 'lucide-react';
import { useActiveDb, useSettings } from '../../hooks/useAppHooks';
import { createTransactionsAtomically } from '../../services/financeService';
import { parseSmartEntryText, type ParsedSmartEntry } from '../../services/smartEntryService';
import { useUIStore } from '../../stores/uiStore';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { Button, FieldLabel, Input, Modal, Select, Textarea } from '../ui/Primitives';

interface SmartEntryModalProps {
  open: boolean;
  onClose: () => void;
}

const SAMPLE_PHRASES = [
  'Spent 250 on lunch and 150 on transportation.',
  'Nakareceive ako ng 25000 na sahod.',
  'Nagbayad ng 1500 sa kuryente gamit ang GCash.',
  'Bought groceries worth ₱1,250.50 yesterday.',
];

export const SmartEntryModal: React.FC<SmartEntryModalProps> = ({ open, onClose }) => {
  const db = useActiveDb();
  const settings = useSettings();
  const pushToast = useUIStore((s) => s.pushToast);

  const accounts = useLiveQuery(() => db.accounts.filter((a) => !a.archived).toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.archived).toArray(), [db]) ?? [];

  const [inputText, setInputText] = useState('');
  const [drafts, setDrafts] = useState<ParsedSmartEntry[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const runParse = (textToParse = inputText) => {
    setError('');
    const result = parseSmartEntryText(textToParse, {
      accounts,
      categories,
      currency: settings.currency,
      timezone: settings.timezone,
      defaultAccountId: settings.defaultAccountId,
    });
    setDrafts(result.entries);
    setWarnings(result.warnings);
  };

  const updateDraft = (id: string, patch: Partial<ParsedSmartEntry>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleConfirmSave = async () => {
    setError('');
    const invalid = drafts.find((d) => !d.amountMinor || d.amountMinor <= 0 || !d.description.trim());
    if (invalid) {
      setError('Every recognized row must have a positive amount and description before saving.');
      return;
    }

    setSaving(true);
    try {
      await createTransactionsAtomically(
        db,
        drafts.map((d) => ({
          type: d.type,
          status: 'posted',
          amountMinor: d.amountMinor!,
          currency: settings.currency,
          accountId: d.accountId,
          categoryId: d.categoryId,
          description: d.description.trim(),
          transactionDate: d.transactionDate,
          tags: ['smart-entry'],
        }))
      );
      pushToast({
        title: `Saved ${drafts.length} ${drafts.length === 1 ? 'transaction' : 'transactions'}`,
        description: 'Processed 100% locally with Offline Smart Entry.',
        variant: 'success',
      });
      setInputText('');
      setDrafts([]);
      setWarnings([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transactions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Offline Smart Entry"
      subtitle="Recognizes English and Filipino income & expense phrases completely locally. No external servers."
      maxWidth="2xl"
    >
      <div className="space-y-4">
        <div>
          <FieldLabel htmlFor="smart-entry-input">Describe your transactions</FieldLabel>
          <Textarea
            id="smart-entry-input"
            rows={3}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Spent 250 on lunch and 150 on transportation."
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SAMPLE_PHRASES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setInputText(sample);
                  runParse(sample);
                }}
                className="text-xs px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <Button onClick={() => runParse()} disabled={!inputText.trim()}>
            <Sparkles className="w-4 h-4" />
            Recognize Entries
          </Button>
        </div>

        {warnings.length > 0 && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">
            {warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {drafts.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Editable Preview ({drafts.length})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Amber outlines highlight inferred or missing fields — review before confirming.
              </span>
            </div>

            <div className="space-y-3">
              {drafts.map((item) => {
                const catsForType = categories.filter((c) => c.kind === item.type);
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Source: &ldquo;{item.rawSegment}&rdquo;
                      </span>
                      <button
                        type="button"
                        onClick={() => removeDraft(item.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Remove parsed entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <FieldLabel>Type</FieldLabel>
                        <Select
                          value={item.type}
                          onChange={(e) => {
                            const nextType = e.target.value as 'income' | 'expense';
                            const firstCat = categories.find((c) => c.kind === nextType);
                            updateDraft(item.id, {
                              type: nextType,
                              categoryId: firstCat?.id ?? item.categoryId,
                              categoryName: firstCat?.name ?? item.categoryName,
                              uncertainFields: item.uncertainFields.filter((f) => f !== 'type'),
                            });
                          }}
                        >
                          <option value="expense">Expense</option>
                          <option value="income">Income</option>
                        </Select>
                      </div>

                      <div>
                        <FieldLabel required>Amount ({settings.currency})</FieldLabel>
                        <Input
                          type="number"
                          step="0.01"
                          value={item.amountMinor ? formatInputAmount(item.amountMinor, settings.currency) : ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            let minor: number | null = null;
                            try {
                              if (raw.trim()) minor = toMinorUnits(raw, settings.currency);
                            } catch {
                              minor = null;
                            }
                            updateDraft(item.id, {
                              amountMinor: minor,
                              uncertainFields: minor
                                ? item.uncertainFields.filter((f) => f !== 'amount')
                                : [...new Set([...item.uncertainFields, 'amount' as const])],
                            });
                          }}
                          placeholder="Enter amount"
                          className={`font-mono tabular-nums ${
                            item.uncertainFields.includes('amount')
                              ? 'border-amber-500 ring-1 ring-amber-400'
                              : ''
                          }`}
                        />
                      </div>

                      <div>
                        <FieldLabel>Date</FieldLabel>
                        <Input
                          type="date"
                          value={item.transactionDate}
                          onChange={(e) => updateDraft(item.id, { transactionDate: e.target.value })}
                        />
                      </div>

                      <div>
                        <FieldLabel>Category</FieldLabel>
                        <Select
                          value={item.categoryId}
                          onChange={(e) => {
                            const found = catsForType.find((c) => c.id === e.target.value);
                            updateDraft(item.id, {
                              categoryId: e.target.value,
                              categoryName: found?.name ?? '',
                              uncertainFields: item.uncertainFields.filter((f) => f !== 'category'),
                            });
                          }}
                          className={
                            item.uncertainFields.includes('category')
                              ? 'border-amber-500 ring-1 ring-amber-400'
                              : ''
                          }
                        >
                          {catsForType.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <FieldLabel>Account</FieldLabel>
                        <Select
                          value={item.accountId}
                          onChange={(e) => {
                            const found = accounts.find((a) => a.id === e.target.value);
                            updateDraft(item.id, {
                              accountId: e.target.value,
                              accountName: found?.name ?? '',
                              uncertainFields: item.uncertainFields.filter((f) => f !== 'account'),
                            });
                          }}
                          className={
                            item.uncertainFields.includes('account')
                              ? 'border-amber-500 ring-1 ring-amber-400'
                              : ''
                          }
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <FieldLabel>Description</FieldLabel>
                        <Input
                          value={item.description}
                          onChange={(e) => updateDraft(item.id, { description: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={() => void handleConfirmSave()} disabled={saving}>
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : `Confirm & Save (${drafts.length})`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
