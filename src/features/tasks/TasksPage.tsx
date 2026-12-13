import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckSquare,
  Copy,
  Edit2,
  ListChecks,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../../components/ui/Primitives';
import { useActiveDb, useSettings } from '../../hooks/useAppHooks';
import {
  addSubtask,
  archiveTask,
  deleteRecurringTask,
  deleteSubtask,
  deleteTask,
  duplicateTask,
  processDueRecurringTasks,
  saveRecurringTask,
  saveTask,
  setTaskStatus,
  toggleRecurringTask,
  toggleSubtask,
} from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import type { RecurrenceFrequency, Task, TaskPriority, TaskStatus, TaskViewMode } from '../../types/database';
import { formatDisplayDate, getTodayBusinessDate } from '../../utilities/dates';

const KANBAN_COLUMNS: Array<{ status: TaskStatus; label: string; color: string }> = [
  { status: 'todo', label: 'To Do', color: '#64748B' },
  { status: 'in_progress', label: 'In Progress', color: '#2563EB' },
  { status: 'waiting', label: 'Waiting', color: '#F59E0B' },
  { status: 'completed', label: 'Completed', color: '#10B981' },
];

export const TasksPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const pushToast = useUIStore((s) => s.pushToast);

  const allTasks = useLiveQuery(() => db.tasks.toArray(), [db]) ?? [];
  const recurringTasks = useLiveQuery(() => db.recurringTasks.toArray(), [db]) ?? [];
  const subtasks = useLiveQuery(() => db.subtasks.toArray(), [db]) ?? [];
  const projects = useLiveQuery(() => db.projects.filter((p) => !p.archived).toArray(), [db]) ?? [];

  const today = getTodayBusinessDate(settings.timezone);
  const [view, setView] = useState<TaskViewMode>(settings.defaultTaskView || 'list');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'due_asc' | 'priority' | 'created_desc'>('due_asc');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recFreq, setRecFreq] = useState<RecurrenceFrequency>('weekly');
  const [recPriority, setRecPriority] = useState<TaskPriority>('medium');
  const [recNextDue, setRecNextDue] = useState(today);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [subtaskModalTask, setSubtaskModalTask] = useState<Task | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(settings.defaultTaskPriority);
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [dueTime, setDueTime] = useState('');
  const [projectId, setProjectId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');

  const tasks = useMemo(() => allTasks.filter((t) => t.archived === showArchived), [allTasks, showArchived]);
  const projMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (projectFilter !== 'all' && t.projectId !== projectFilter) return false;
        if (q && !`${t.title} ${t.description || ''} ${t.tags.join(' ')}`.toLowerCase().includes(q)) {
          return false;
        }
        if (view === 'today') return t.dueDate === today && t.status !== 'cancelled';
        if (view === 'upcoming') return !!t.dueDate && t.dueDate > today && !['completed', 'cancelled'].includes(t.status);
        if (view === 'overdue') return !!t.dueDate && t.dueDate < today && !['completed', 'cancelled'].includes(t.status);
        if (view === 'completed') return t.status === 'completed';
        return true;
      })
      .sort((a, b) => {
        const prioRank = { urgent: 0, high: 1, medium: 2, low: 3 };
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (b.status === 'completed' && a.status !== 'completed') return -1;
        if (sortBy === 'priority') {
          return prioRank[a.priority] - prioRank[b.priority] || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        }
        if (sortBy === 'created_desc') {
          return b.createdAt.localeCompare(a.createdAt);
        }
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        return prioRank[a.priority] - prioRank[b.priority];
      });
  }, [tasks, search, priorityFilter, projectFilter, view, today, sortBy]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setPriority(settings.defaultTaskPriority);
    setStatus('todo');
    setStartDate('');
    setDueDate(today);
    setDueTime('');
    setProjectId('');
    setTagsText('');
    setEstimatedMinutes('');
    setModalOpen(true);
  };

  const openEdit = (t: Task) => {
    setEditing(t);
    setTitle(t.title);
    setDescription(t.description || '');
    setPriority(t.priority);
    setStatus(t.status);
    setStartDate(t.startDate || '');
    setDueDate(t.dueDate || '');
    setDueTime(t.dueTime || '');
    setProjectId(t.projectId || '');
    setTagsText(t.tags.join(', '));
    setEstimatedMinutes(t.estimatedMinutes ? String(t.estimatedMinutes) : '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveTask(db, {
        id: editing?.id,
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        status,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        dueTime: dueTime || undefined,
        projectId: projectId || undefined,
        tags: tagsText.split(',').map((s) => s.trim()).filter(Boolean),
        estimatedMinutes: estimatedMinutes ? Number(estimatedMinutes) : undefined,
      });
      pushToast({ title: editing ? 'Task updated' : 'Task created', variant: 'success' });
      setModalOpen(false);
    } catch (err) {
      pushToast({
        title: 'Unable to save task',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  const priorityTextClass = (p: TaskPriority) =>
    p === 'urgent'
      ? 'text-red-600 dark:text-red-400 font-semibold'
      : p === 'high'
      ? 'text-amber-600 dark:text-amber-400 font-medium'
      : p === 'medium'
      ? 'text-blue-600 dark:text-blue-400'
      : 'text-slate-500';

  const moveKanban = async (task: Task, dir: -1 | 1) => {
    const idx = KANBAN_COLUMNS.findIndex((c) => c.status === task.status);
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < KANBAN_COLUMNS.length) {
      await setTaskStatus(db, task.id, KANBAN_COLUMNS[nextIdx].status);
    }
  };

  const activeTaskSubtasks = useMemo(
    () => (subtaskModalTask ? subtasks.filter((s) => s.taskId === subtaskModalTask.id) : []),
    [subtasks, subtaskModalTask]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Tasks"
        description={`${tasks.filter((t) => !['completed', 'cancelled'].includes(t.status)).length} active · ${tasks.filter((t) => t.status === 'completed').length} completed`}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setShowArchived((v) => !v)}>
              <Archive className="w-4 h-4" />
              {showArchived ? 'View Active' : 'Archived'}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setRecurringModalOpen(true)}>
              <Repeat className="w-4 h-4" />
              Recurring ({recurringTasks.filter((r) => r.active).length})
            </Button>
            <Button size="sm" onClick={openNew}>
              <Plus className="w-4 h-4" />
              New Task
            </Button>
          </>
        }
      />

      {/* View Switcher + Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          {(
            [
              { id: 'list', label: 'All List' },
              { id: 'kanban', label: 'Kanban' },
              { id: 'today', label: 'Today' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                view === tab.id
                  ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks..." className="pl-9" />
          </div>
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="due_asc">Sort: Due Date</option>
            <option value="priority">Sort: Priority</option>
            <option value="created_desc">Sort: Newest</option>
          </Select>
        </div>
      </div>

      {/* Kanban Board View */}
      {view === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {KANBAN_COLUMNS.map((col, colIdx) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.status);
            const isDropTarget = dragOverCol === col.status;
            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.status) setDragOverCol(col.status);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.status) setDragOverCol(null);
                }}
                onDrop={async () => {
                  setDragOverCol(null);
                  if (draggedTaskId) {
                    await setTaskStatus(db, draggedTaskId, col.status);
                    setDraggedTaskId(null);
                  }
                }}
                className={`rounded-xl border p-3 min-h-[400px] flex flex-col transition-all ${
                  isDropTarget
                    ? 'border-[var(--dailyos-accent)] ring-2 ring-[var(--dailyos-accent)]/25 bg-blue-50/40 dark:bg-blue-950/25'
                    : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-[#0B1120]'
                }`}
              >
                <div className="flex items-center justify-between px-1.5 pb-3 mb-2 border-b border-slate-200/70 dark:border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: col.color }} />
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">{col.label}</h3>
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="h-24 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[11px] text-slate-400 dark:text-slate-500">
                      Drop tasks here
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const subs = subtasks.filter((s) => s.taskId === task.id);
                      const doneSubs = subs.filter((s) => s.completed).length;
                      const subPct = subs.length > 0 ? Math.round((doneSubs / subs.length) * 100) : 0;
                      const isOverdue = task.dueDate && task.dueDate < today && !['completed', 'cancelled'].includes(task.status);
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggedTaskId(task.id)}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverCol(null);
                          }}
                          className={`rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-grab active:cursor-grabbing ${
                            draggedTaskId === task.id ? 'opacity-55 scale-[0.98]' : ''
                          }`}
                        >
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                            {task.title}
                          </div>
                          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className={`capitalize ${priorityTextClass(task.priority)}`}>
                              {task.priority}
                            </span>
                            {task.dueDate && (
                              <span className={`font-mono tabular-nums ${isOverdue ? 'text-red-600 dark:text-red-400 font-medium' : ''}`}>
                                · {formatDisplayDate(task.dueDate, settings.locale)}
                              </span>
                            )}
                            {task.projectId && <span className="truncate max-w-[140px]">· {projMap.get(task.projectId)}</span>}
                          </div>
                          {subs.length > 0 && (
                            <div className="mt-2.5 space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                                <span>Checklist</span>
                                <span>{doneSubs}/{subs.length}</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-500 transition-all duration-200"
                                  style={{ width: `${subPct}%` }}
                                />
                              </div>
                            </div>
                          )}
                          {/* Keyboard-accessible column move + edit controls */}
                          <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                            <div className="flex gap-0.5">
                              <button
                                type="button"
                                disabled={colIdx === 0}
                                onClick={() => void moveKanban(task, -1)}
                                aria-label={`Move ${task.title} left`}
                                className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer transition-colors"
                              >
                                <ArrowLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={colIdx === KANBAN_COLUMNS.length - 1}
                                onClick={() => void moveKanban(task, 1)}
                                aria-label={`Move ${task.title} right`}
                                className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer transition-colors"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex gap-0.5">
                              <button
                                type="button"
                                onClick={() => setSubtaskModalTask(task)}
                                aria-label="Manage checklist"
                                className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(task)}
                                aria-label="Edit task"
                                className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title="No tasks in this view"
          description="Create a task, assign it to a project, or add subtasks to stay organized."
          action={<Button onClick={openNew}>Add Task</Button>}
        />
      ) : (
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredTasks.map((task) => {
            const subs = subtasks.filter((s) => s.taskId === task.id);
            const doneSubs = subs.filter((s) => s.completed).length;
            const isOverdue = task.dueDate && task.dueDate < today && !['completed', 'cancelled'].includes(task.status);
            return (
              <div
                key={task.id}
                className="px-4 py-3.5 flex items-start sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() =>
                      void setTaskStatus(db, task.id, task.status === 'completed' ? 'todo' : 'completed')
                    }
                    aria-label={task.status === 'completed' ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      task.status === 'completed'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 hover:border-[#2563EB]'
                    }`}
                  >
                    {task.status === 'completed' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-medium ${
                        task.status === 'completed'
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={`capitalize ${priorityTextClass(task.priority)}`}>{task.priority}</span>
                      <span>· {task.status.replace('_', ' ')}</span>
                      {task.dueDate && (
                        <span className={`font-mono tabular-nums ${isOverdue ? 'text-red-600 font-medium' : ''}`}>
                          · Due {formatDisplayDate(task.dueDate, settings.locale)}
                        </span>
                      )}
                      {task.projectId && <span>· {projMap.get(task.projectId)}</span>}
                      {subs.length > 0 && (
                        <span className="font-mono">· {doneSubs}/{subs.length} subtasks</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSubtaskModalTask(task)}
                    className="p-1.5 rounded text-slate-400 hover:text-blue-600 cursor-pointer"
                    title="Checklist / Subtasks"
                  >
                    <ListChecks className="w-4 h-4" />
                  </button>
                  {task.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => void setTaskStatus(db, task.id, 'todo')}
                      className="p-1.5 rounded text-slate-400 hover:text-amber-600 cursor-pointer"
                      title="Reopen task"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(task)}
                    className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await duplicateTask(db, task.id);
                      pushToast({ title: 'Task duplicated', variant: 'info' });
                    }}
                    className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await archiveTask(db, task.id, !task.archived);
                      pushToast({ title: task.archived ? 'Task restored' : 'Task archived', variant: 'info' });
                    }}
                    className="p-1.5 rounded text-slate-400 hover:text-amber-600 cursor-pointer"
                    title={task.archived ? 'Restore from archive' : 'Archive task'}
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteId(task.id)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Task Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Task' : 'New Task'}>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <FieldLabel required>Title</FieldLabel>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task title" required autoFocus />
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details, acceptance criteria..." />
          </div>
          <div className="grid grid-cols-2 gap-4">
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
              <FieldLabel>Status</FieldLabel>
              <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting">Waiting</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Start Date</FieldLabel>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Due Date</FieldLabel>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Due Time</FieldLabel>
              <Input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Project</FieldLabel>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Estimated Minutes</FieldLabel>
              <Input type="number" min={1} value={estimatedMinutes} onChange={(e) => setEstimatedMinutes(e.target.value)} placeholder="45" />
            </div>
          </div>
          <div>
            <FieldLabel>Tags (Comma-separated)</FieldLabel>
            <Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="work, urgent, finance" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Task'}</Button>
          </div>
        </form>
      </Modal>

      {/* Subtasks Checklist Modal */}
      <Modal
        open={!!subtaskModalTask}
        onClose={() => setSubtaskModalTask(null)}
        title={subtaskModalTask ? `Checklist — ${subtaskModalTask.title}` : ''}
      >
        {subtaskModalTask && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newSubtaskTitle.trim()) return;
                await addSubtask(db, subtaskModalTask.id, newSubtaskTitle);
                setNewSubtaskTitle('');
              }}
              className="flex gap-2"
            >
              <Input
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                placeholder="Add a subtask item..."
                autoFocus
              />
              <Button type="submit">Add</Button>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeTaskSubtasks.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No subtasks yet.</p>
              ) : (
                activeTaskSubtasks.map((sub) => (
                  <div key={sub.id} className="py-2.5 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 text-sm cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={sub.completed}
                        onChange={() => void toggleSubtask(db, sub.id)}
                      />
                      <span className={sub.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void deleteSubtask(db, sub.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Recurring Tasks Manager Modal (IndexedDB Store #13) */}
      <Modal
        open={recurringModalOpen}
        onClose={() => setRecurringModalOpen(false)}
        title="Recurring Task Schedules"
        subtitle="Automatically generates due tasks without creating duplicates."
        maxWidth="lg"
      >
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!recTitle.trim()) return;
              await saveRecurringTask(db, {
                title: recTitle.trim(),
                priority: recPriority,
                frequency: recFreq,
                nextDueDate: recNextDue,
                tags: [],
                active: true,
              });
              const created = await processDueRecurringTasks(db, today);
              setRecTitle('');
              pushToast({
                title: 'Recurring task added',
                description: created > 0 ? `Generated ${created} due task immediately.` : undefined,
                variant: 'success',
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <div className="sm:col-span-2">
              <Input
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                placeholder="e.g. Weekly finance review"
                required
              />
            </div>
            <Select value={recFreq} onChange={(e) => setRecFreq(e.target.value as RecurrenceFrequency)}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="biweekly">Biweekly</option>
              <option value="monthly">Monthly</option>
            </Select>
            <Input type="date" value={recNextDue} onChange={(e) => setRecNextDue(e.target.value)} />
            <div className="sm:col-span-2">
              <Select value={recPriority} onChange={(e) => setRecPriority(e.target.value as TaskPriority)}>
                <option value="low">Low Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent Priority</option>
              </Select>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" className="w-full">
                <Plus className="w-3.5 h-3.5" /> Add Schedule
              </Button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
            {recurringTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No recurring task schedules yet.</p>
            ) : (
              recurringTasks.map((rt) => (
                <div key={rt.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">{rt.title}</div>
                    <div className="text-slate-400 capitalize font-mono">
                      {rt.frequency} · Next: {rt.nextDueDate} · {rt.active ? 'Active' : 'Paused'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => void toggleRecurringTask(db, rt.id)}>
                      {rt.active ? 'Pause' : 'Resume'}
                    </Button>
                    <button
                      type="button"
                      onClick={() => void deleteRecurringTask(db, rt.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label={`Delete recurring task ${rt.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) {
            await deleteTask(db, deleteId);
            pushToast({ title: 'Task deleted', variant: 'info' });
          }
        }}
        title="Delete Task"
        message="Permanently delete this task and its subtasks?"
        confirmLabel="Delete"
      />
    </div>
  );
};
