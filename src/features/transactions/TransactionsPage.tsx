import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeftRight,
  Copy,
  Download,
  Edit2,
  Eye,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { TransactionFormModal } from '../../components/common/TransactionFormModal';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  bulkDeleteTransactions,
  deleteTransaction,
  duplicateTransaction,
} from '../../services/financeService';
import { exportReportCsv } from '../../services/reportService';
import { useUIStore } from '../../stores/uiStore';
import type { Transaction } from '../../types/database';
import { fromMinorUnits } from '../../utilities/currency';
import { formatDisplayDate } from '../../utilities/dates';

export const TransactionsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const pushToast = useUIStore((s) => s.pushToast);

  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];
  const accounts = useLiveQuery(() => db.accounts.toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), [db]) ?? [];
  const projects = useLiveQuery(() => db.projects.toArray(), [db]) ?? [];

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const catColorMap = useMemo(() => new Map(categories.map((c) => [c.id, c.color])), [categories]);
  const projMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (
        accountFilter !== 'all' &&
        t.accountId !== accountFilter &&
        t.destinationAccountId !== accountFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && t.categoryId !== categoryFilter) return false;
      if (projectFilter !== 'all' && t.projectId !== projectFilter) return false;
      if (startDate && t.transactionDate < startDate) return false;
      if (endDate && t.transactionDate > endDate) return false;
      if (q) {
        const hay = `${t.description} ${t.merchant || ''} ${t.notes || ''} ${t.tags.join(' ')} ${catMap.get(t.categoryId || '') || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'date_desc') {
        return b.transactionDate.localeCompare(a.transactionDate) || b.createdAt.localeCompare(a.createdAt);
      }
      if (sortBy === 'date_asc') {
        return a.transactionDate.localeCompare(b.transactionDate) || a.createdAt.localeCompare(b.createdAt);
      }
      if (sortBy === 'amount_desc') return b.amountMinor - a.amountMinor;
      return a.amountMinor - b.amountMinor;
    });
    return list;
  }, [
    transactions,
    search,
    typeFilter,
    statusFilter,
    accountFilter,
    categoryFilter,
    projectFilter,
    startDate,
    endDate,
    sortBy,
    catMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.status !== 'posted') continue;
      if (tx.type === 'income') income += tx.amountMinor;
      if (tx.type === 'expense') expense += tx.amountMinor;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    const allSelected = paginated.every((t) => selectedIds.has(t.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginated.map((t) => t.id)));
    }
  };

  const handleExportFilteredCsv = () => {
    exportReportCsv({
      id: 'monthly_financial',
      title: 'Filtered Transactions Export',
      dateRangeLabel: `${startDate || 'All'} to ${endDate || 'All'}`,
      generatedAt: new Date().toISOString(),
      summary: [],
      columns: ['Date', 'Type', 'Status', 'Description', 'Merchant', 'Category', 'Account', 'Project', 'Amount'],
      rows: filtered.map((t) => [
        t.transactionDate,
        t.type,
        t.status,
        t.description,
        t.merchant || '',
        t.type === 'transfer' ? 'Transfer' : catMap.get(t.categoryId || '') || '',
        accMap.get(t.accountId) || '',
        projMap.get(t.projectId || '') || '',
        fromMinorUnits(t.amountMinor, settings.currency),
      ]),
    });
    pushToast({ title: 'Exported filtered transactions to CSV', variant: 'success' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transactions"
        description={`${filtered.length} matching records · Income ${fmt(filteredTotals.income)} · Expenses ${fmt(filteredTotals.expense)}`}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={handleExportFilteredCsv} disabled={filtered.length === 0}>
              <Download className="w-4 h-4" />
              Export CSV
            </Button>
            <Button size="sm" variant="secondary" onClick={() => openQuickAction('smart_entry')}>
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              Smart Entry
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Add Transaction
            </Button>
          </>
        }
      />

      {/* Filters Toolbar */}
      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search description, merchant, tag..."
              className="pl-9"
            />
          </div>
          <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
            <option value="all">All Types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer">Transfer</option>
          </Select>
          <Select value={accountFilter} onChange={(e) => { setAccountFilter(e.target.value); setPage(1); }}>
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
          <Select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}>
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Select value={projectFilter} onChange={(e) => { setProjectFilter(e.target.value); setPage(1); }}>
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="all">All Statuses</option>
            <option value="posted">Posted</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} aria-label="Start date" />
          <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} aria-label="End date" />
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="date_desc">Newest First</option>
            <option value="date_asc">Oldest First</option>
            <option value="amount_desc">Highest Amount</option>
            <option value="amount_asc">Lowest Amount</option>
          </Select>
        </div>

        {selectedIds.size > 0 && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {selectedIds.size} selected
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setSelectedIds(new Set())}>
                Clear Selection
              </Button>
              <Button size="sm" variant="danger" onClick={() => setBulkDeleteConfirm(true)}>
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected
              </Button>
            </div>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="w-5 h-5" />}
          title="No transactions match your filters"
          description="Record your income, expenses, or account transfers to start tracking cash flow."
          action={
            <Button onClick={() => { setEditingTx(null); setModalOpen(true); }}>
              <Plus className="w-4 h-4" />
              Add First Transaction
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#151F33]/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 w-10">
                    <input
                      type="checkbox"
                      checked={paginated.length > 0 && paginated.every((t) => selectedIds.has(t.id))}
                      onChange={toggleSelectPage}
                      aria-label="Select all visible transactions"
                    />
                  </th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-3">Category / Account</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {paginated.map((tx) => {
                  const catColor = tx.type === 'transfer' ? '#2563EB' : catColorMap.get(tx.categoryId || '') || '#94A3B8';
                  const statusTone =
                    tx.status === 'posted'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : tx.status === 'pending'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400 line-through';

                  return (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-[#151F33]/50 transition-colors ${
                        selectedIds.has(tx.id) ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <td className="py-3 pl-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(tx.id)}
                          onChange={() => toggleSelect(tx.id)}
                          aria-label={`Select ${tx.description}`}
                        />
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDisplayDate(tx.transactionDate, settings.locale)}
                      </td>
                      <td className="py-3 px-3 max-w-[280px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.description}
                        </div>
                        {(tx.merchant || tx.projectId) && (
                          <div className="text-xs text-slate-400 dark:text-slate-500 truncate mt-0.5">
                            {[tx.merchant, tx.projectId ? projMap.get(tx.projectId) : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: catColor }}
                          />
                          <span className="truncate">
                            {tx.type === 'transfer'
                              ? `${accMap.get(tx.accountId) || '?'} → ${accMap.get(tx.destinationAccountId || '') || '?'}`
                              : `${catMap.get(tx.categoryId || '') || 'Uncategorized'} · ${accMap.get(tx.accountId) || '?'}`}
                          </span>
                        </div>
                      </td>
                      <td className={`py-3 px-3 text-xs font-medium capitalize whitespace-nowrap ${statusTone}`}>
                        {tx.status}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-semibold whitespace-nowrap tabular-nums ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : tx.type === 'expense'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {fmt(tx.amountMinor)}
                      </td>
                      <td className="py-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => setDetailTx(tx)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                            title="View Details"
                            aria-label={`View details for ${tx.description}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setModalOpen(true);
                            }}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                            title="Edit"
                            aria-label={`Edit ${tx.description}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await duplicateTransaction(db, tx.id);
                              pushToast({ title: 'Transaction duplicated', variant: 'info' });
                            }}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                            title="Duplicate"
                            aria-label={`Duplicate ${tx.description}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tx.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer transition-colors"
                            title="Delete"
                            aria-label={`Delete ${tx.description}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Transaction Cards */}
          <div className="md:hidden space-y-2.5">
            {paginated.map((tx) => (
              <div
                key={tx.id}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {tx.description}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatDisplayDate(tx.transactionDate, settings.locale)} ·{' '}
                      {tx.type === 'transfer'
                        ? `${accMap.get(tx.accountId)} → ${accMap.get(tx.destinationAccountId || '')}`
                        : `${catMap.get(tx.categoryId || '') || 'Uncategorized'} · ${accMap.get(tx.accountId)}`}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                      tx.type === 'income'
                        ? 'text-emerald-600'
                        : tx.type === 'expense'
                        ? 'text-red-600'
                        : 'text-blue-600'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                    {fmt(tx.amountMinor)}
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="capitalize text-slate-400">{tx.type} · {tx.status}</span>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setDetailTx(tx)}
                      className="text-[#2563EB] font-medium"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => { setEditingTx(tx); setModalOpen(true); }}
                      className="text-slate-600 dark:text-slate-300 font-medium"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tx.id)}
                      className="text-red-600 font-medium"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-mono tabular-nums">
                Page {page} of {totalPages} ({filtered.length} records)
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <TransactionFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        editingTransaction={editingTx}
      />

      <Modal
        open={!!detailTx}
        onClose={() => setDetailTx(null)}
        title="Transaction Details"
        subtitle={detailTx ? `${detailTx.type.toUpperCase()} · ${detailTx.status.toUpperCase()}` : undefined}
      >
        {detailTx && (
          <div className="space-y-4 text-sm">
            <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="font-semibold text-slate-900 dark:text-white">{detailTx.description}</div>
              <div
                className={`text-lg font-bold font-mono tabular-nums ${
                  detailTx.type === 'income'
                    ? 'text-emerald-600'
                    : detailTx.type === 'expense'
                    ? 'text-red-600'
                    : 'text-blue-600'
                }`}
              >
                {detailTx.type === 'income' ? '+' : detailTx.type === 'expense' ? '-' : ''}
                {fmt(detailTx.amountMinor)}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">Date &amp; Time</dt>
                <dd className="font-mono mt-0.5 text-slate-800 dark:text-slate-200">
                  {detailTx.transactionDate} {detailTx.transactionTime || ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Account</dt>
                <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                  {detailTx.type === 'transfer'
                    ? `${accMap.get(detailTx.accountId) || '?'} → ${accMap.get(detailTx.destinationAccountId || '') || '?'}`
                    : accMap.get(detailTx.accountId) || 'Unknown'}
                </dd>
              </div>
              {detailTx.type !== 'transfer' && (
                <div>
                  <dt className="text-slate-400">Category</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {catMap.get(detailTx.categoryId || '') || 'Uncategorized'}
                  </dd>
                </div>
              )}
              {detailTx.merchant && (
                <div>
                  <dt className="text-slate-400">Merchant</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{detailTx.merchant}</dd>
                </div>
              )}
              {detailTx.paymentMethod && (
                <div>
                  <dt className="text-slate-400">Payment Method</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{detailTx.paymentMethod}</dd>
                </div>
              )}
              {detailTx.projectId && (
                <div>
                  <dt className="text-slate-400">Linked Project</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {projMap.get(detailTx.projectId) || detailTx.projectId}
                  </dd>
                </div>
              )}
              {detailTx.tags.length > 0 && (
                <div className="col-span-2">
                  <dt className="text-slate-400">Tags</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200 font-mono">
                    {detailTx.tags.join(', ')}
                  </dd>
                </div>
              )}
              {detailTx.notes && (
                <div className="col-span-2">
                  <dt className="text-slate-400">Notes</dt>
                  <dd className="mt-0.5 text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {detailTx.notes}
                  </dd>
                </div>
              )}
            </dl>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button variant="secondary" onClick={() => setDetailTx(null)}>Close</Button>
              <Button
                onClick={() => {
                  const target = detailTx;
                  setDetailTx(null);
                  setEditingTx(target);
                  setModalOpen(true);
                }}
              >
                <Edit2 className="w-3.5 h-3.5" />
                Edit Transaction
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteTransaction(db, deleteTarget);
            pushToast({ title: 'Transaction deleted', variant: 'info' });
          }
        }}
        title="Delete Transaction"
        message="This will permanently remove the transaction and immediately recalculate your account balance and budgets."
        confirmLabel="Delete"
      />

      <ConfirmDialog
        open={bulkDeleteConfirm}
        onClose={() => setBulkDeleteConfirm(false)}
        onConfirm={async () => {
          await bulkDeleteTransactions(db, Array.from(selectedIds));
          setSelectedIds(new Set());
          pushToast({ title: 'Selected transactions deleted', variant: 'info' });
        }}
        title="Delete Selected Transactions"
        message={`Permanently delete ${selectedIds.size} selected transactions? Account balances will be recalculated immediately.`}
        confirmLabel="Delete All"
      />
    </div>
  );
};
