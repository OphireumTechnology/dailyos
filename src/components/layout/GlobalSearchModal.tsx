import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Briefcase,
  Calendar,
  CheckSquare,
  Command,
  CornerDownLeft,
  FileBarChart2,
  FileText,
  FolderKanban,
  HardDrive,
  Landmark,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { useActiveDb, useCurrencyFormatter } from '../../hooks/useAppHooks';
import { useUIStore } from '../../stores/uiStore';

interface SearchEntry {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export const GlobalSearchModal: React.FC = () => {
  const open = useUIStore((s) => s.searchOpen);
  const setOpen = useUIStore((s) => s.setSearchOpen);
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const navigate = useNavigate();
  const db = useActiveDb();
  const fmt = useCurrencyFormatter();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, setOpen]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const data = useLiveQuery(
    async () => {
      if (!open) return null;
      const [transactions, accounts, tasks, notes, projects, applications, events, goals] =
        await Promise.all([
          db.transactions.orderBy('transactionDate').reverse().limit(100).toArray(),
          db.accounts.toArray(),
          db.tasks.toArray(),
          db.notes.filter((n) => !n.trashed).toArray(),
          db.projects.toArray(),
          db.jobApplications.toArray(),
          db.events.toArray(),
          db.savingsGoals.toArray(),
        ]);
      return { transactions, accounts, tasks, notes, projects, applications, events, goals };
    },
    [db, open]
  );

  const items = useMemo<SearchEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const go = (path: string) => () => {
      setOpen(false);
      navigate(path);
    };
    const act = (action: Parameters<typeof openQuickAction>[0]) => () => {
      setOpen(false);
      openQuickAction(action);
    };

    const commands: SearchEntry[] = [
      { id: 'cmd_exp', group: 'Quick Commands', title: 'Add Expense', subtitle: 'Log a new expense transaction', icon: <Plus className="w-4 h-4 text-red-500" />, onSelect: act('expense') },
      { id: 'cmd_inc', group: 'Quick Commands', title: 'Add Income', subtitle: 'Record salary or freelance income', icon: <Plus className="w-4 h-4 text-emerald-500" />, onSelect: act('income') },
      { id: 'cmd_trf', group: 'Quick Commands', title: 'Transfer Funds', subtitle: 'Move money between financial accounts', icon: <ArrowLeftRight className="w-4 h-4 text-blue-500" />, onSelect: act('transfer') },
      { id: 'cmd_smart', group: 'Quick Commands', title: 'Smart Entry (Offline)', subtitle: 'Type expenses in English or Filipino', icon: <Sparkles className="w-4 h-4 text-indigo-500" />, onSelect: act('smart_entry') },
      { id: 'cmd_task', group: 'Quick Commands', title: 'Create Task', subtitle: 'Add a new personal or project task', icon: <CheckSquare className="w-4 h-4 text-blue-600" />, onSelect: act('task') },
      { id: 'cmd_note', group: 'Quick Commands', title: 'Create Note', subtitle: 'Open Notes workspace to write Markdown', icon: <FileText className="w-4 h-4 text-amber-500" />, onSelect: go('/notes') },
      { id: 'cmd_proj', group: 'Quick Commands', title: 'Create Project', subtitle: 'Manage milestones, tasks & budget', icon: <FolderKanban className="w-4 h-4 text-violet-500" />, onSelect: go('/projects') },
      { id: 'cmd_app', group: 'Quick Commands', title: 'Add Job Application', subtitle: 'Track roles and interview stages', icon: <Briefcase className="w-4 h-4 text-cyan-600" />, onSelect: go('/applications') },
      { id: 'cmd_timer', group: 'Quick Commands', title: 'Start Focus Timer', subtitle: 'Launch Pomodoro deep work session', icon: <Timer className="w-4 h-4 text-emerald-600" />, onSelect: go('/focus') },
      { id: 'cmd_rep', group: 'Quick Commands', title: 'Open Reports & Export', subtitle: 'Generate XLSX, PDF, CSV or JSON', icon: <FileBarChart2 className="w-4 h-4 text-slate-500" />, onSelect: go('/reports') },
      { id: 'cmd_bak', group: 'Quick Commands', title: 'Export Backup', subtitle: 'Download full local JSON snapshot', icon: <HardDrive className="w-4 h-4 text-slate-500" />, onSelect: go('/backup') },
      { id: 'cmd_set', group: 'Quick Commands', title: 'Open Settings', subtitle: 'Currency, timezone, theme & storage', icon: <Settings className="w-4 h-4 text-slate-500" />, onSelect: go('/settings') },
    ];

    const matchedCommands = q
      ? commands.filter((c) => `${c.title} ${c.subtitle}`.toLowerCase().includes(q))
      : commands.slice(0, 8);

    if (!q || !data) return matchedCommands;

    const results: SearchEntry[] = [...matchedCommands];

    data.transactions
      .filter((t) => `${t.description} ${t.merchant || ''} ${t.tags.join(' ')}`.toLowerCase().includes(q))
      .slice(0, 6)
      .forEach((t) =>
        results.push({
          id: t.id,
          group: 'Transactions',
          title: t.description,
          subtitle: `${t.transactionDate} · ${fmt(t.amountMinor)}`,
          icon: <ArrowLeftRight className="w-4 h-4 text-slate-400" />,
          onSelect: go('/transactions'),
        })
      );

    data.accounts
      .filter((a) => a.name.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((a) =>
        results.push({
          id: a.id,
          group: 'Accounts',
          title: a.name,
          subtitle: a.type.replace('_', ' '),
          icon: <Landmark className="w-4 h-4 text-blue-500" />,
          onSelect: go('/accounts'),
        })
      );

    data.tasks
      .filter((t) => `${t.title} ${t.description || ''}`.toLowerCase().includes(q))
      .slice(0, 6)
      .forEach((t) =>
        results.push({
          id: t.id,
          group: 'Tasks',
          title: t.title,
          subtitle: `${t.status.replace('_', ' ')}${t.dueDate ? ` · Due ${t.dueDate}` : ''}`,
          icon: <CheckSquare className="w-4 h-4 text-emerald-500" />,
          onSelect: go('/tasks'),
        })
      );

    data.notes
      .filter((n) => `${n.title} ${n.content} ${n.category}`.toLowerCase().includes(q))
      .slice(0, 5)
      .forEach((n) =>
        results.push({
          id: n.id,
          group: 'Notes',
          title: n.title,
          subtitle: n.category,
          icon: <FileText className="w-4 h-4 text-amber-500" />,
          onSelect: go('/notes'),
        })
      );

    data.projects
      .filter((p) => `${p.name} ${p.clientName || ''}`.toLowerCase().includes(q))
      .slice(0, 5)
      .forEach((p) =>
        results.push({
          id: p.id,
          group: 'Projects',
          title: p.name,
          subtitle: `${p.clientName || 'Personal'} · ${p.status}`,
          icon: <FolderKanban className="w-4 h-4 text-violet-500" />,
          onSelect: go('/projects'),
        })
      );

    data.applications
      .filter((j) => `${j.company} ${j.jobTitle}`.toLowerCase().includes(q))
      .slice(0, 5)
      .forEach((j) =>
        results.push({
          id: j.id,
          group: 'Job Applications',
          title: `${j.jobTitle} — ${j.company}`,
          subtitle: j.status.replace('_', ' '),
          icon: <Briefcase className="w-4 h-4 text-cyan-600" />,
          onSelect: go('/applications'),
        })
      );

    data.events
      .filter((ev) => ev.title.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((ev) =>
        results.push({
          id: ev.id,
          group: 'Calendar Events',
          title: ev.title,
          subtitle: ev.eventDate,
          icon: <Calendar className="w-4 h-4 text-blue-500" />,
          onSelect: go('/calendar'),
        })
      );

    data.goals
      .filter((g) => g.name.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((g) =>
        results.push({
          id: g.id,
          group: 'Savings Goals',
          title: g.name,
          subtitle: `Target ${fmt(g.targetAmountMinor)}`,
          icon: <PiggyBank className="w-4 h-4 text-emerald-500" />,
          onSelect: go('/savings'),
        })
      );

    return results;
  }, [query, data, fmt, navigate, openQuickAction, setOpen]);

  const grouped = items.reduce<Record<string, SearchEntry[]>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(items.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].onSelect();
    }
  };

  let flatIdx = -1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Global Search and Command Palette"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.985 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#0E1525] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search transactions, tasks, notes, projects, jobs, or commands..."
                className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedIndex(0);
                  }}
                  className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto py-2">
              {items.length === 0 ? (
                <div className="py-12 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No matching records or commands found for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                Object.entries(grouped).map(([groupName, groupItems]) => (
                  <div key={groupName} className="mb-2 last:mb-0">
                    <div className="px-4 py-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      {groupName}
                    </div>
                    {groupItems.map((item) => {
                      flatIdx += 1;
                      const currentIdx = flatIdx;
                      const active = currentIdx === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(currentIdx)}
                          onClick={item.onSelect}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--dailyos-accent-soft)] text-slate-900 dark:text-white'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <span className="w-7 h-7 rounded-lg bg-slate-100/90 dark:bg-slate-800/90 flex items-center justify-center shrink-0">
                            {item.icon}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium truncate">{item.title}</div>
                            {item.subtitle && (
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {item.subtitle}
                              </div>
                            )}
                          </div>
                          {active && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120]/60 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <Command className="w-3.5 h-3.5" /> ↑↓ to navigate · ↵ to open
              </span>
              <span className="font-mono">ESC to close</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
