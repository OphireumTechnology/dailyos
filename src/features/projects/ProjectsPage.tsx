import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  CheckCircle2,
  Edit2,
  ExternalLink,
  FolderKanban,
  Plus,
  Search,
} from 'lucide-react';
import { CircularProgressRing } from '../../components/ui/DataVisuals';
import {
  Button,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  calculateProjectStats,
  saveMilestone,
  saveProject,
  saveTask,
  setTaskStatus,
  toggleMilestone,
} from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import type { Project, ProjectStatus, TaskPriority } from '../../types/database';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { formatDisplayDate } from '../../utilities/dates';
import { sanitizeExternalUrl } from '../../utilities/validation';

export const ProjectsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const pushToast = useUIStore((s) => s.pushToast);

  const projects = useLiveQuery(() => db.projects.toArray(), [db]) ?? [];
  const tasks = useLiveQuery(() => db.tasks.toArray(), [db]) ?? [];
  const milestones = useLiveQuery(() => db.milestones.toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [clientName, setClientName] = useState('');
  const [category, setCategory] = useState('Software Engineering');
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('planning');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [estBudgetStr, setEstBudgetStr] = useState('0');
  const [contractStr, setContractStr] = useState('0');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [notes, setNotes] = useState('');

  // Quick milestone / task in detail view
  const [newMsTitle, setNewMsTitle] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (p.archived !== showArchived) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q && !`${p.name} ${p.clientName || ''} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, search, statusFilter, showArchived]);

  const detailProject = projects.find((p) => p.id === detailProjectId) ?? null;

  const openNew = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setClientName('');
    setCategory('Software Engineering');
    setStartDate('');
    setDeadline('');
    setStatus('planning');
    setPriority('medium');
    setEstBudgetStr('0');
    setContractStr('0');
    setRepositoryUrl('');
    setWebsiteUrl('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setName(p.name);
    setDescription(p.description || '');
    setClientName(p.clientName || '');
    setCategory(p.category);
    setStartDate(p.startDate || '');
    setDeadline(p.deadline || '');
    setStatus(p.status);
    setPriority(p.priority);
    setEstBudgetStr(formatInputAmount(p.estimatedBudgetMinor, settings.currency));
    setContractStr(formatInputAmount(p.contractValueMinor, settings.currency));
    setRepositoryUrl(p.repositoryUrl || '');
    setWebsiteUrl(p.websiteUrl || '');
    setNotes(p.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveProject(db, {
        id: editing?.id,
        name: name.trim(),
        description: description.trim() || undefined,
        clientName: clientName.trim() || undefined,
        category: category.trim() || 'General',
        startDate: startDate || undefined,
        deadline: deadline || undefined,
        status,
        priority,
        estimatedBudgetMinor: toMinorUnits(estBudgetStr || '0', settings.currency),
        contractValueMinor: toMinorUnits(contractStr || '0', settings.currency),
        repositoryUrl: repositoryUrl.trim() || undefined,
        websiteUrl: websiteUrl.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      pushToast({ title: editing ? 'Project updated' : 'Project created', variant: 'success' });
      setModalOpen(false);
    } catch (err) {
      pushToast({
        title: 'Unable to save project',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Projects"
        description="Track client engagements, milestones, eligible task completion, and actual linked expenses."
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="w-4 h-4" />
            New Project
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search projects or clients..." className="pl-9" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-48">
          <option value="all">All Statuses</option>
          <option value="planning">Planning</option>
          <option value="development">Development</option>
          <option value="testing">Testing</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </Select>
        <Button size="sm" variant="secondary" onClick={() => setShowArchived((v) => !v)}>
          <Archive className="w-4 h-4" />
          {showArchived ? 'View Active' : 'View Archived'}
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title="No projects found"
          description="Organize your freelance or personal projects with tasks, milestones, and budget tracking."
          action={<Button onClick={openNew}>Create First Project</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((proj) => {
            const st = calculateProjectStats(proj, tasks, transactions);
            const safeRepo = sanitizeExternalUrl(proj.repositoryUrl);
            const budgetRatio =
              proj.estimatedBudgetMinor > 0
                ? Math.min(100, Math.round((st.actualExpensesMinor / proj.estimatedBudgetMinor) * 100))
                : 0;
            const overBudget =
              proj.estimatedBudgetMinor > 0 && st.actualExpensesMinor > proj.estimatedBudgetMinor;
            const ringColor =
              proj.status === 'completed'
                ? '#10B981'
                : proj.status === 'on_hold'
                ? '#F59E0B'
                : 'var(--dailyos-accent)';

            return (
              <div
                key={proj.id}
                className="group rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <CircularProgressRing
                        percent={st.progressPercent}
                        size={56}
                        strokeWidth={5.5}
                        color={ringColor}
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setDetailProjectId(proj.id)}
                          className="text-left text-base font-semibold text-slate-900 dark:text-white group-hover:text-[var(--dailyos-accent)] transition-colors truncate block w-full cursor-pointer"
                        >
                          {proj.name}
                        </button>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize truncate">
                          {proj.clientName || 'Personal'} · {proj.status.replace('_', ' ')}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 mt-1">
                          {st.completedEligibleTasks}/{st.totalEligibleTasks} tasks · <span className="capitalize font-sans">{proj.priority}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(proj)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                        aria-label={`Edit ${proj.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await db.projects.update(proj.id, { archived: !proj.archived });
                          pushToast({ title: proj.archived ? 'Project restored' : 'Project archived', variant: 'info' });
                        }}
                        className="p-1.5 rounded-md text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer transition-colors"
                        aria-label={`Archive ${proj.name}`}
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {proj.description && (
                    <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {proj.description}
                    </p>
                  )}

                  {/* Budget Utilization Meter */}
                  <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-slate-400 block text-[10px] font-sans">Actual Spend</span>
                        <span className={overBudget ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-slate-800 dark:text-slate-100 font-medium'}>
                          {fmt(st.actualExpensesMinor)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-400 block text-[10px] font-sans">Est. Budget</span>
                        <span className="text-slate-800 dark:text-slate-100 font-medium">
                          {fmt(proj.estimatedBudgetMinor)}
                        </span>
                      </div>
                    </div>
                    {proj.estimatedBudgetMinor > 0 && (
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            overBudget ? 'bg-red-500' : budgetRatio > 80 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${budgetRatio}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setDetailProjectId(proj.id)}
                    className="font-medium text-[var(--dailyos-accent)] hover:underline cursor-pointer"
                  >
                    Open Project Details
                  </button>
                  <div className="flex items-center gap-2 text-slate-400">
                    {proj.deadline && (
                      <span className="font-mono tabular-nums">{formatDisplayDate(proj.deadline, settings.locale)}</span>
                    )}
                    {safeRepo && (
                      <a
                        href={safeRepo}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-slate-800 dark:hover:text-white transition-colors"
                        title="Open repository"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Project Create/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Project' : 'Create Project'} maxWidth="xl">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Project Name</FieldLabel>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <FieldLabel>Client Name</FieldLabel>
              <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Personal or Client Corp" />
            </div>
            <div>
              <FieldLabel>Category</FieldLabel>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Status</FieldLabel>
              <Select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                <option value="planning">Planning</option>
                <option value="development">Development</option>
                <option value="testing">Testing</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Priority</FieldLabel>
              <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Start Date</FieldLabel>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Deadline</FieldLabel>
              <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Estimated Budget ({settings.currency})</FieldLabel>
              <Input type="number" step="0.01" value={estBudgetStr} onChange={(e) => setEstBudgetStr(e.target.value)} className="font-mono" />
            </div>
            <div>
              <FieldLabel>Contract Value ({settings.currency})</FieldLabel>
              <Input type="number" step="0.01" value={contractStr} onChange={(e) => setContractStr(e.target.value)} className="font-mono" />
            </div>
            <div>
              <FieldLabel>Repository URL (https://)</FieldLabel>
              <Input type="url" value={repositoryUrl} onChange={(e) => setRepositoryUrl(e.target.value)} placeholder="https://github.com/..." />
            </div>
            <div>
              <FieldLabel>Website URL (https://)</FieldLabel>
              <Input type="url" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://..." />
            </div>
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <FieldLabel>Project Notes</FieldLabel>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Architecture notes, client deliverables, or links..." />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Project'}</Button>
          </div>
        </form>
      </Modal>

      {/* Project Details Modal (Tasks + Milestones + Expenses) */}
      <Modal
        open={!!detailProject}
        onClose={() => setDetailProjectId(null)}
        title={detailProject?.name || ''}
        subtitle={detailProject ? `${detailProject.clientName || 'Personal'} · ${detailProject.status.replace('_', ' ')}` : ''}
        maxWidth="2xl"
      >
        {detailProject && (() => {
          const st = calculateProjectStats(detailProject, tasks, transactions);
          const projTasks = tasks.filter((t) => t.projectId === detailProject.id && !t.archived);
          const projMs = milestones.filter((m) => m.projectId === detailProject.id);
          const projTx = transactions
            .filter((tx) => tx.projectId === detailProject.id && tx.status === 'posted')
            .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
          const safeRepoUrl = sanitizeExternalUrl(detailProject.repositoryUrl);
          const safeSiteUrl = sanitizeExternalUrl(detailProject.websiteUrl);
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-xs text-slate-500">Task Progress</div>
                  <div className="text-lg font-bold font-mono mt-0.5">{st.progressPercent}%</div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-xs text-slate-500">Actual Spend</div>
                  <div className="text-lg font-bold font-mono mt-0.5">{fmt(st.actualExpensesMinor)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-xs text-slate-500">Contract Value</div>
                  <div className="text-lg font-bold font-mono mt-0.5">{fmt(detailProject.contractValueMinor)}</div>
                </div>
              </div>

              {(safeRepoUrl || safeSiteUrl || detailProject.notes) && (
                <div className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap gap-3">
                    {safeRepoUrl && (
                      <a href={safeRepoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#2563EB] hover:underline">
                        <ExternalLink className="w-3.5 h-3.5" /> Repository
                      </a>
                    )}
                    {safeSiteUrl && (
                      <a href={safeSiteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#2563EB] hover:underline">
                        <ExternalLink className="w-3.5 h-3.5" /> Website
                      </a>
                    )}
                  </div>
                  {detailProject.notes && (
                    <p className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{detailProject.notes}</p>
                  )}
                </div>
              )}

              {/* Milestones */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Milestones</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newMsTitle.trim()) return;
                    await saveMilestone(db, detailProject.id, newMsTitle);
                    setNewMsTitle('');
                  }}
                  className="flex gap-2 mb-3"
                >
                  <Input value={newMsTitle} onChange={(e) => setNewMsTitle(e.target.value)} placeholder="Add project milestone..." />
                  <Button size="sm" type="submit">Add</Button>
                </form>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {projMs.map((m) => (
                    <label key={m.id} className="flex items-center gap-2.5 py-2 text-sm cursor-pointer">
                      <input type="checkbox" checked={m.completed} onChange={() => void toggleMilestone(db, m.id)} />
                      <span className={m.completed ? 'line-through text-slate-400' : ''}>{m.title}</span>
                    </label>
                  ))}
                  {projMs.length === 0 && <p className="text-xs text-slate-400 py-2">No milestones yet.</p>}
                </div>
              </div>

              {/* Associated Tasks */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                  Project Tasks ({st.completedEligibleTasks}/{st.totalEligibleTasks} completed)
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newTaskTitle.trim()) return;
                    await saveTask(db, {
                      title: newTaskTitle.trim(),
                      priority: 'medium',
                      status: 'todo',
                      projectId: detailProject.id,
                      tags: [],
                    });
                    setNewTaskTitle('');
                  }}
                  className="flex gap-2 mb-3"
                >
                  <Input value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Add task linked to this project..." />
                  <Button size="sm" type="submit">Add Task</Button>
                </form>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {projTasks.map((t) => (
                    <div key={t.id} className="flex items-center justify-between py-2 text-sm">
                      <button
                        type="button"
                        onClick={() => void setTaskStatus(db, t.id, t.status === 'completed' ? 'todo' : 'completed')}
                        className="flex items-center gap-2 text-left cursor-pointer"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 ${t.status === 'completed' ? 'text-emerald-600' : 'text-slate-300'}`}
                        />
                        <span className={t.status === 'completed' ? 'line-through text-slate-400' : ''}>
                          {t.title}
                        </span>
                      </button>
                      <span className="text-xs text-slate-400 capitalize">{t.status.replace('_', ' ')}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Associated Financial Transactions */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                  Linked Expenses &amp; Income ({projTx.length})
                </h3>
                {projTx.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No transactions linked to this project yet. Select this project when logging expenses or income.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto text-xs">
                    {projTx.map((tx) => (
                      <div key={tx.id} className="py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{tx.description}</div>
                          <div className="text-slate-400 font-mono">{tx.transactionDate}</div>
                        </div>
                        <span
                          className={`font-mono font-semibold shrink-0 tabular-nums ${
                            tx.type === 'income' ? 'text-emerald-600' : 'text-red-600'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}{fmt(tx.amountMinor)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
