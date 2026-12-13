import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Edit2, Flame, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react';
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
import { DEFAULT_HABIT_SUGGESTIONS } from '../../database/seed/defaults';
import { useActiveDb, useSettings } from '../../hooks/useAppHooks';
import {
  calculateHabitStats,
  deleteHabit,
  logHabitProgress,
  saveHabit,
} from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import type { Habit } from '../../types/database';
import { addDaysToBusinessDate, getTodayBusinessDate } from '../../utilities/dates';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const HabitsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const pushToast = useUIStore((s) => s.pushToast);

  const today = getTodayBusinessDate(settings.timezone);
  const habits = useLiveQuery(() => db.habits.filter((h) => h.active).toArray(), [db]) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), [db]) ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [color, setColor] = useState('#10B981');
  const [frequency, setFrequency] = useState<'daily' | 'scheduled'>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [dailyTarget, setDailyTarget] = useState(1);
  const [unit, setUnit] = useState('time');

  const openNewHabit = () => {
    setEditingHabit(null);
    setName('');
    setColor('#10B981');
    setFrequency('daily');
    setWeekdays([1, 2, 3, 4, 5]);
    setDailyTarget(1);
    setUnit('time');
    setModalOpen(true);
  };

  const openEditHabit = (h: Habit) => {
    setEditingHabit(h);
    setName(h.name);
    setColor(h.color);
    setFrequency(h.frequency);
    setWeekdays(h.scheduledWeekdays);
    setDailyTarget(h.dailyTarget);
    setUnit(h.unit);
    setModalOpen(true);
  };

  // 42-day completion heatmap
  const heatmapDays = useMemo(() => {
    const days: Array<{ date: string; completedCount: number; ratio: number }> = [];
    for (let i = 41; i >= 0; i--) {
      const date = addDaysToBusinessDate(today, -i);
      const count = habitLogs.filter((l) => l.businessDate === date && l.completed).length;
      const ratio = habits.length > 0 ? count / habits.length : 0;
      days.push({ date, completedCount: count, ratio });
    }
    return days;
  }, [habitLogs, habits.length, today]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await saveHabit(db, {
      id: editingHabit?.id,
      name: name.trim(),
      icon: editingHabit?.icon ?? 'Flame',
      color,
      frequency,
      scheduledWeekdays: frequency === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : weekdays,
      dailyTarget: Math.max(1, dailyTarget),
      unit: unit.trim() || 'time',
      startDate: editingHabit?.startDate ?? today,
      active: true,
    });
    pushToast({ title: editingHabit ? 'Habit updated' : 'Habit added', variant: 'success' });
    setModalOpen(false);
    setEditingHabit(null);
    setName('');
  };

  const quickAddSuggestion = async (s: (typeof DEFAULT_HABIT_SUGGESTIONS)[number]) => {
    await saveHabit(db, {
      name: s.name,
      icon: s.icon,
      color: s.color,
      description: s.description,
      frequency: 'daily',
      scheduledWeekdays: [0, 1, 2, 3, 4, 5, 6],
      dailyTarget: s.dailyTarget,
      unit: s.unit,
      startDate: today,
      active: true,
    });
    pushToast({ title: `Added habit "${s.name}"`, variant: 'success' });
  };

  const toggleWeekday = (d: number) => {
    setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Habit Tracker"
        description={`Business date: ${today}. Streaks are calculated strictly against scheduled weekdays with duplicate prevention.`}
        actions={
          <Button size="sm" onClick={openNewHabit}>
            <Plus className="w-4 h-4" />
            New Habit
          </Button>
        }
      />

      {habits.length === 0 ? (
        <div className="space-y-6">
          <EmptyState
            icon={<Flame className="w-5 h-5" />}
            title="Start building consistent daily habits"
            description="Add a custom habit or choose from proven daily templates below."
            action={<Button onClick={() => setModalOpen(true)}>Create Custom Habit</Button>}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {DEFAULT_HABIT_SUGGESTIONS.map((s) => (
              <button
                key={s.name}
                type="button"
                onClick={() => void quickAddSuggestion(s)}
                className="text-left rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[var(--dailyos-accent)] transition-colors cursor-pointer"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{s.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Target: {s.dailyTarget} {s.unit}/day
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {habits.map((habit) => {
              const st = calculateHabitStats(habit, habitLogs, today);
              return (
                <div
                  key={habit.id}
                  className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: habit.color }} />
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {habit.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Goal: {habit.dailyTarget} {habit.unit} ·{' '}
                        {habit.frequency === 'daily'
                          ? 'Every day'
                          : habit.scheduledWeekdays.map((d) => WEEKDAY_LABELS[d]).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditHabit(habit)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        aria-label={`Edit ${habit.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteId(habit.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Delete ${habit.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Action Controls: Quantity or Complete/Undo */}
                  <div className="mt-4 flex items-center justify-between gap-3">
                    {habit.dailyTarget > 1 ? (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void logHabitProgress(db, habit.id, today, st.todayValue - 1)}
                          disabled={st.todayValue <= 0}
                          aria-label={`Decrease ${habit.name}`}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </Button>
                        <span className="font-mono text-sm font-semibold tabular-nums min-w-[72px] text-center">
                          {st.todayValue} / {habit.dailyTarget}
                        </span>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void logHabitProgress(db, habit.id, today, st.todayValue + 1)}
                          aria-label={`Increase ${habit.name}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </Button>
                        {!st.todayCompleted && (
                          <Button
                            size="sm"
                            onClick={() => void logHabitProgress(db, habit.id, today, habit.dailyTarget)}
                          >
                            Complete
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant={st.todayCompleted ? 'secondary' : 'primary'}
                        onClick={() =>
                          void logHabitProgress(db, habit.id, today, st.todayCompleted ? 0 : habit.dailyTarget)
                        }
                      >
                        {st.todayCompleted ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            Completed (Undo)
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Mark Done Today
                          </>
                        )}
                      </Button>
                    )}

                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {st.currentStreak}d streak
                      </div>
                      <div className="text-[11px] text-slate-400">Best: {st.longestStreak}d</div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                    <span>7-day rate: {st.weeklyCompletionRate}%</span>
                    <span>30-day rate: {st.monthlyCompletionRate}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 42-Day Completion Heatmap */}
          <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  6-Week Consistency Heatmap
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Daily habit completion intensity across the past 42 days
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Less</span>
                <span className="w-3 h-3 rounded-xs bg-slate-100 dark:bg-slate-800" />
                <span className="w-3 h-3 rounded-xs bg-emerald-200 dark:bg-emerald-950" />
                <span className="w-3 h-3 rounded-xs bg-emerald-400 dark:bg-emerald-700" />
                <span className="w-3 h-3 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
                <span>More</span>
              </div>
            </div>
            <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
              {heatmapDays.map((d) => {
                const isTodayCell = d.date === today;
                const bg =
                  d.ratio === 0
                    ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500'
                    : d.ratio < 0.4
                    ? 'bg-emerald-200/90 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200'
                    : d.ratio < 0.75
                    ? 'bg-emerald-400 dark:bg-emerald-700 text-white'
                    : 'bg-emerald-600 dark:bg-emerald-500 text-white';
                return (
                  <div
                    key={d.date}
                    title={`${d.date}: ${d.completedCount}/${habits.length} habits completed`}
                    className={`h-8 rounded-md ${bg} flex items-center justify-center font-mono text-[10px] tabular-nums transition-transform duration-150 hover:scale-105 ${
                      isTodayCell ? 'ring-2 ring-[var(--dailyos-accent)] ring-offset-1 dark:ring-offset-[#0E1525]' : ''
                    }`}
                  >
                    {d.date.slice(8)}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingHabit ? 'Edit Habit' : 'Create New Habit'}>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel required>Habit Name</FieldLabel>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Drink Water" required autoFocus />
            </div>
            <div>
              <FieldLabel>Daily Target</FieldLabel>
              <Input type="number" min={1} value={dailyTarget} onChange={(e) => setDailyTarget(Math.max(1, Number(e.target.value)))} />
            </div>
            <div>
              <FieldLabel>Unit</FieldLabel>
              <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="glasses, mins, pages" />
            </div>
            <div>
              <FieldLabel>Frequency</FieldLabel>
              <Select value={frequency} onChange={(e) => setFrequency(e.target.value as 'daily' | 'scheduled')}>
                <option value="daily">Every Day</option>
                <option value="scheduled">Specific Weekdays</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Color</FieldLabel>
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 p-1" />
            </div>
          </div>

          {frequency === 'scheduled' && (
            <div>
              <FieldLabel>Scheduled Days</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS.map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => toggleWeekday(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      weekdays.includes(idx)
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editingHabit ? 'Save Changes' : 'Create Habit'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) {
            await deleteHabit(db, deleteId);
            pushToast({ title: 'Habit deleted', variant: 'info' });
          }
        }}
        title="Delete Habit"
        message="Remove this habit and its completion history?"
        confirmLabel="Delete"
      />
    </div>
  );
};
