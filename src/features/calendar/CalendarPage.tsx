import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  Button,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Textarea,
} from '../../components/ui/Primitives';
import { useActiveDb, useSettings } from '../../hooks/useAppHooks';
import {
  buildUnifiedCalendarItems,
  deleteCalendarEvent,
  saveCalendarEvent,
  type UnifiedCalendarItem,
  type UnifiedCalendarKind,
} from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import {
  addDaysToBusinessDate,
  addMonthsToBusinessDate,
  daysInMonth,
  formatBusinessDate,
  formatDisplayDate,
  formatDisplayTime,
  getTodayBusinessDate,
  getWeekdayOfBusinessDate,
  getWeekRange,
  parseBusinessDate,
} from '../../utilities/dates';

export const CalendarPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const navigate = useNavigate();
  const pushToast = useUIStore((s) => s.pushToast);

  const today = getTodayBusinessDate(settings.timezone);
  const [view, setView] = useState<'month' | 'week' | 'day' | 'agenda'>('month');
  const [cursorDate, setCursorDate] = useState(today);
  const [selectedDay, setSelectedDay] = useState(today);
  const [eventModal, setEventModal] = useState(false);

  // Personal Event Form
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(today);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [allDay, setAllDay] = useState(false);
  const [color, setColor] = useState('#2563EB');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  const [hiddenKinds, setHiddenKinds] = useState<Set<UnifiedCalendarKind>>(() => new Set(['habit']));

  // Pull live source records WITHOUT duplicating them into calendar storage
  const events = useLiveQuery(() => db.events.toArray(), [db]) ?? [];
  const tasks = useLiveQuery(() => db.tasks.toArray(), [db]) ?? [];
  const projects = useLiveQuery(() => db.projects.toArray(), [db]) ?? [];
  const applications = useLiveQuery(() => db.jobApplications.toArray(), [db]) ?? [];
  const bills = useLiveQuery(() => db.recurringTransactions.toArray(), [db]) ?? [];
  const savings = useLiveQuery(() => db.savingsGoals.toArray(), [db]) ?? [];
  const habits = useLiveQuery(() => db.habits.filter((h) => h.active).toArray(), [db]) ?? [];

  const { year, month } = parseBusinessDate(cursorDate);
  const monthGridDays = useMemo(() => {
    const firstOfMonth = formatBusinessDate(year, month, 1);
    const firstDow = getWeekdayOfBusinessDate(firstOfMonth);
    const leadOffset = (firstDow - settings.weekStartDay + 7) % 7;
    const totalDays = daysInMonth(year, month);
    const cells: string[] = [];
    const totalCells = Math.ceil((leadOffset + totalDays) / 7) * 7;
    for (let i = 0; i < totalCells; i++) {
      cells.push(addDaysToBusinessDate(firstOfMonth, i - leadOffset));
    }
    return cells;
  }, [year, month, settings.weekStartDay]);

  const weekDays = useMemo(() => {
    const { startDate } = getWeekRange(cursorDate, settings.weekStartDay);
    return Array.from({ length: 7 }, (_, i) => addDaysToBusinessDate(startDate, i));
  }, [cursorDate, settings.weekStartDay]);

  const habitWindowStart =
    view === 'month'
      ? monthGridDays[0]
      : view === 'week'
      ? weekDays[0]
      : view === 'day'
      ? cursorDate
      : today;
  const habitWindowEnd =
    view === 'month'
      ? monthGridDays[monthGridDays.length - 1]
      : view === 'week'
      ? weekDays[6]
      : view === 'day'
      ? cursorDate
      : addDaysToBusinessDate(today, 14);

  const unifiedItems = useMemo<UnifiedCalendarItem[]>(() => {
    const all = buildUnifiedCalendarItems({
      tasks,
      projects,
      jobApplications: applications,
      recurringTransactions: bills,
      savingsGoals: savings,
      events,
      habits: hiddenKinds.has('habit') ? [] : habits,
      habitWindowStart,
      habitWindowEnd,
    });
    return all.filter((item) => !hiddenKinds.has(item.kind));
  }, [events, tasks, projects, applications, bills, savings, habits, habitWindowStart, habitWindowEnd, hiddenKinds]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarItem[]>();
    for (const item of unifiedItems) {
      if (!map.has(item.date)) map.set(item.date, []);
      map.get(item.date)!.push(item);
    }
    return map;
  }, [unifiedItems]);

  const toggleKind = (kind: UnifiedCalendarKind) => {
    setHiddenKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  };

  const weekdayHeaders =
    settings.weekStartDay === 1
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const shiftCursor = (dir: -1 | 1) => {
    if (view === 'month') setCursorDate(addMonthsToBusinessDate(cursorDate, dir));
    else if (view === 'week') setCursorDate(addDaysToBusinessDate(cursorDate, dir * 7));
    else setCursorDate(addDaysToBusinessDate(cursorDate, dir));
  };

  const monthHeading = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await saveCalendarEvent(db, {
      title: title.trim(),
      eventDate,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime,
      allDay,
      color,
      location: location.trim() || undefined,
      description: description.trim() || undefined,
    });
    pushToast({ title: 'Calendar event added', variant: 'success' });
    setEventModal(false);
    setTitle('');
    setLocation('');
    setDescription('');
  };

  const selectedDayItems = itemsByDate.get(selectedDay) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Unified Calendar"
        description={`Timezone: ${settings.timezone}. Aggregates tasks, deadlines, interviews, recurring bills, savings goals, and personal events.`}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEventDate(selectedDay);
              setEventModal(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Add Event
          </Button>
        }
      />

      {/* Calendar Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => { setCursorDate(today); setSelectedDay(today); }}>
            Today
          </Button>
          <Button size="sm" variant="ghost" onClick={() => shiftCursor(-1)} aria-label="Previous period">
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => shiftCursor(1)} aria-label="Next period">
            <ChevronRight className="w-4 h-4" />
          </Button>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white ml-1">
            {view === 'day' ? formatDisplayDate(cursorDate, settings.locale) : monthHeading}
          </h2>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          {(['month', 'week', 'day', 'agenda'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                view === v
                  ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Category Legend & Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(
          [
            { kind: 'event', label: 'Events', color: '#4F46E5' },
            { kind: 'task', label: 'Tasks', color: '#2563EB' },
            { kind: 'interview', label: 'Interviews', color: '#0891B2' },
            { kind: 'project', label: 'Project Deadlines', color: '#7C3AED' },
            { kind: 'bill', label: 'Recurring Bills', color: '#EF4444' },
            { kind: 'savings', label: 'Savings Deadlines', color: '#10B981' },
            { kind: 'habit', label: 'Habit Schedules', color: '#10B981' },
          ] as Array<{ kind: UnifiedCalendarKind; label: string; color: string }>
        ).map((l) => {
          const active = !hiddenKinds.has(l.kind);
          return (
            <button
              key={l.kind}
              type="button"
              onClick={() => toggleKind(l.kind)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                active
                  ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1525] text-slate-700 dark:text-slate-200'
                  : 'border-slate-200 dark:border-slate-800 text-slate-400 line-through opacity-60'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: l.color }} />
              {l.label}
            </button>
          );
        })}
      </div>

      {view === 'month' && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
          <div className="xl:col-span-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#151F33]/70 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 py-2.5">
              {weekdayHeaders.map((h) => (
                <div key={h}>{h}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
              {monthGridDays.map((d) => {
                const isCurrentMonth = parseBusinessDate(d).month === month;
                const isToday = d === today;
                const isSelected = d === selectedDay;
                const dayItems = itemsByDate.get(d) ?? [];
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDay(d)}
                    className={`min-h-[86px] sm:min-h-[100px] p-1.5 text-left align-top flex flex-col transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-inset ring-[var(--dailyos-accent)]/50'
                        : !isCurrentMonth
                        ? 'bg-slate-50/60 dark:bg-[#070B14]/40 text-slate-400'
                        : 'hover:bg-slate-50 dark:hover:bg-[#151F33]/50'
                    }`}
                  >
                    <span
                      className={`text-xs font-mono tabular-nums w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday ? 'bg-[var(--dailyos-accent)] text-white font-bold' : ''
                      }`}
                    >
                      {parseBusinessDate(d).day}
                    </span>
                    <div className="mt-1 space-y-0.5 w-full overflow-hidden">
                      {dayItems.slice(0, 3).map((item) => (
                        <div
                          key={item.id}
                          className="text-[10px] truncate px-1 py-0.5 rounded text-white font-medium"
                          style={{ backgroundColor: item.color }}
                        >
                          {item.title}
                        </div>
                      ))}
                      {dayItems.length > 3 && (
                        <div className="text-[10px] text-slate-400 pl-1 font-mono">
                          +{dayItems.length - 3} more
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Inspector */}
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] h-fit">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {formatDisplayDate(selectedDay, settings.locale)}
                </h3>
                <p className="text-xs text-slate-400">{selectedDayItems.length} scheduled items</p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEventDate(selectedDay);
                  setEventModal(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
            </div>
            <div className="mt-3 space-y-2.5">
              {selectedDayItems.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No scheduled items on this day.</p>
              ) : (
                selectedDayItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => item.kind !== 'event' && navigate(item.route)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 capitalize">
                        {item.kind}
                        {item.time ? ` · ${formatDisplayTime(item.time, settings.timeFormat)}` : ''}
                      </div>
                    </button>
                    {item.kind === 'event' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCalendarEvent(db, item.sourceId);
                          pushToast({ title: 'Event deleted', variant: 'info' });
                        }}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Delete event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((d) => {
            const list = itemsByDate.get(d) ?? [];
            return (
              <div
                key={d}
                className={`rounded-xl border p-3 min-h-[240px] ${
                  d === today
                    ? 'border-[#2563EB] bg-blue-50/30 dark:bg-blue-950/20'
                    : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525]'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
                  {formatDisplayDate(d, settings.locale)}
                </div>
                <div className="mt-2 space-y-1.5">
                  {list.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.route)}
                      className="w-full text-left text-[11px] p-1.5 rounded text-white font-medium truncate cursor-pointer"
                      style={{ backgroundColor: item.color }}
                    >
                      {item.time ? `${item.time} ` : ''}{item.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'day' && (
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5">
          <h3 className="text-sm font-semibold mb-4">{formatDisplayDate(cursorDate, settings.locale)}</h3>
          <div className="space-y-2.5">
            {(itemsByDate.get(cursorDate) ?? []).length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No items scheduled for this day.</p>
            ) : (
              (itemsByDate.get(cursorDate) ?? []).map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <button type="button" onClick={() => navigate(item.route)} className="flex items-center gap-3 text-left cursor-pointer">
                    <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: item.color }} />
                    <div>
                      <div className="text-sm font-medium">{item.title}</div>
                      <div className="text-xs text-slate-400 capitalize">
                        {item.kind} {item.time ? `· ${formatDisplayTime(item.time, settings.timeFormat)}` : '· All day'}
                      </div>
                    </div>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {view === 'agenda' && (
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] divide-y divide-slate-100 dark:divide-slate-800">
          {unifiedItems.filter((i) => i.date >= today).slice(0, 40).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.route)}
              className="w-full px-5 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.title}</div>
                  <div className="text-xs text-slate-400 capitalize">{item.kind}</div>
                </div>
              </div>
              <div className="text-xs font-mono text-slate-500 whitespace-nowrap tabular-nums">
                {formatDisplayDate(item.date, settings.locale)}
                {item.time ? ` · ${formatDisplayTime(item.time, settings.timeFormat)}` : ''}
              </div>
            </button>
          ))}
        </div>
      )}

      <Modal open={eventModal} onClose={() => setEventModal(false)} title="Add Personal Calendar Event">
        <form onSubmit={(e) => void handleSaveEvent(e)} className="space-y-4">
          <div>
            <FieldLabel required>Event Title</FieldLabel>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Client review meeting" required autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Date</FieldLabel>
              <Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
            </div>
            <div>
              <FieldLabel>Color</FieldLabel>
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 p-1" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
            <span>All-day event</span>
          </label>
          {!allDay && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <FieldLabel>Start Time</FieldLabel>
                <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
              <div>
                <FieldLabel>End Time</FieldLabel>
                <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </div>
            </div>
          )}
          <div>
            <FieldLabel>Location</FieldLabel>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Optional venue or meeting link" />
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEventModal(false)}>Cancel</Button>
            <Button type="submit">Save Event</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
