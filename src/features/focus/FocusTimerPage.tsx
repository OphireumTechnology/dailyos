import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { Button, FieldLabel, Input, PageHeader, Select } from '../../components/ui/Primitives';
import { useActiveDb, useSettings } from '../../hooks/useAppHooks';
import { sendLocalBrowserNotification } from '../../services/notificationService';
import { recordFocusSession } from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import type { ActiveTimerState, FocusMode } from '../../types/database';
import { addDaysToBusinessDate, getTodayBusinessDate, isDateWithinRange } from '../../utilities/dates';
import { createId } from '../../utilities/identifiers';

const TAB_ID = createId('tab');

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
  } catch {
    // Audio playback blocked by browser autoplay policy
  }
}

export const FocusTimerPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const pushToast = useUIStore((s) => s.pushToast);

  const today = getTodayBusinessDate(settings.timezone);
  const weekStart = addDaysToBusinessDate(today, -6);

  const activeTimer = useLiveQuery(() => db.activeTimers.get('primary'), [db]);
  const sessions =
    useLiveQuery(async () => {
      const list = await db.focusSessions.toArray();
      return list
        .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''))
        .slice(0, 30);
    }, [db]) ?? [];
  const tasks = useLiveQuery(
    () => db.tasks.filter((t) => !t.archived && !['completed', 'cancelled'].includes(t.status)).toArray(),
    [db]
  ) ?? [];

  const [mode, setMode] = useState<FocusMode>('focus');
  const [customMinutes, setCustomMinutes] = useState(settings.focusDurationMinutes || 25);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const completingRef = useRef<string | null>(null);

  const getDefaultMsForMode = (m: FocusMode) => {
    if (m === 'focus') return (customMinutes || settings.focusDurationMinutes || 25) * 60_000;
    if (m === 'short_break') return (settings.shortBreakMinutes || 5) * 60_000;
    return (settings.longBreakMinutes || 15) * 60_000;
  };

  // Sync local mode & task selector from persisted IndexedDB timer on mount / reload
  useEffect(() => {
    if (activeTimer) {
      setMode(activeTimer.mode);
      if (activeTimer.taskId !== undefined) setSelectedTaskId(activeTimer.taskId || '');
    }
  }, [activeTimer?.id, activeTimer?.mode]);

  // Accurate timestamp-based tick + cross-tab BroadcastChannel sync
  useEffect(() => {
    if (activeTimer?.status !== 'running') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [activeTimer?.status]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('dailyos_focus_timer');
    channel.onmessage = () => setNowMs(Date.now());
    return () => channel.close();
  }, []);

  const notifyOtherTabs = () => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('dailyos_focus_timer');
        ch.postMessage({ type: 'timer_sync', tabId: TAB_ID, ts: Date.now() });
        ch.close();
      }
    } catch {
      // BroadcastChannel unavailable
    }
  };

  const durationMs = activeTimer?.durationMs ?? getDefaultMsForMode(mode);
  const elapsedMs = useMemo(() => {
    if (!activeTimer) return 0;
    if (activeTimer.status === 'running' && activeTimer.startedAtMs) {
      return activeTimer.elapsedMs + Math.max(0, nowMs - activeTimer.startedAtMs);
    }
    return activeTimer.elapsedMs;
  }, [activeTimer, nowMs]);

  const remainingMs = Math.max(0, durationMs - elapsedMs);
  const progressRatio = durationMs > 0 ? Math.min(1, elapsedMs / durationMs) : 0;

  // Handle completion safely using unique sessionKey + ownerTabId coordination to prevent duplicate records/chimes
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    if (remainingMs > 0) return;
    if (completingRef.current === activeTimer.sessionKey) return;
    // Allow non-owner tab to take over only if completion is >3s overdue (e.g. original tab was closed/reloaded)
    const overdueMs = elapsedMs - durationMs;
    if (activeTimer.ownerTabId !== TAB_ID && overdueMs < 3000) return;

    completingRef.current = activeTimer.sessionKey;
    const completeNow = async () => {
      const taskRef = tasks.find((t) => t.id === activeTimer.taskId);
      const mins = Math.max(1, Math.round(activeTimer.durationMs / 60_000));
      const { duplicate } = await recordFocusSession(db, {
        sessionKey: activeTimer.sessionKey,
        mode: activeTimer.mode,
        plannedMinutes: mins,
        actualMinutes: mins,
        taskId: activeTimer.taskId,
        taskTitle: taskRef?.title,
        startedAt: new Date(Date.now() - activeTimer.durationMs).toISOString(),
        completedAt: new Date().toISOString(),
        businessDate: getTodayBusinessDate(settings.timezone),
        completed: true,
      });

      if (!duplicate) {
        if (settings.focusSoundEnabled) {
          playCompletionChime();
        }
        if (settings.browserNotificationsEnabled) {
          sendLocalBrowserNotification(
            activeTimer.mode === 'focus' ? 'DailyOS Focus Session Complete' : 'DailyOS Break Complete',
            activeTimer.mode === 'focus'
              ? `Completed ${mins} minutes of deep work.`
              : 'Ready to start your next focus block.'
          );
        }
      }

      const nextCount =
        activeTimer.mode === 'focus'
          ? activeTimer.completedSessionsCount + 1
          : activeTimer.completedSessionsCount;

      const suggestedNextMode: FocusMode =
        activeTimer.mode === 'focus'
          ? nextCount % (settings.longBreakInterval || 4) === 0
            ? 'long_break'
            : 'short_break'
          : 'focus';

      await db.activeTimers.put({
        id: 'primary',
        sessionKey: createId('fs'),
        ownerTabId: TAB_ID,
        mode: suggestedNextMode,
        status: 'idle',
        durationMs:
          suggestedNextMode === 'focus'
            ? (settings.focusDurationMinutes || 25) * 60_000
            : suggestedNextMode === 'short_break'
            ? (settings.shortBreakMinutes || 5) * 60_000
            : (settings.longBreakMinutes || 15) * 60_000,
        elapsedMs: 0,
        taskId: activeTimer.taskId,
        completedSessionsCount: nextCount,
        updatedAt: new Date().toISOString(),
      });
      notifyOtherTabs();

      if (!duplicate) {
        pushToast({
          title: activeTimer.mode === 'focus' ? 'Focus session completed!' : 'Break finished!',
          description:
            activeTimer.mode === 'focus'
              ? `Suggested next: ${suggestedNextMode === 'long_break' ? 'Long Break' : 'Short Break'}`
              : 'Ready for your next focus session.',
          variant: 'success',
        });
      }
    };

    void completeNow();
  }, [activeTimer, remainingMs, elapsedMs, durationMs, db, settings, tasks, pushToast]);

  const startOrResume = async () => {
    const now = Date.now();
    setNowMs(now);
    const nextState: ActiveTimerState = activeTimer
      ? {
          ...activeTimer,
          ownerTabId: TAB_ID,
          status: 'running',
          startedAtMs: now,
          taskId: selectedTaskId || undefined,
          updatedAt: new Date().toISOString(),
        }
      : {
          id: 'primary',
          sessionKey: createId('fs'),
          ownerTabId: TAB_ID,
          mode,
          status: 'running',
          durationMs: getDefaultMsForMode(mode),
          elapsedMs: 0,
          startedAtMs: now,
          taskId: selectedTaskId || undefined,
          completedSessionsCount: 0,
          updatedAt: new Date().toISOString(),
        };
    await db.activeTimers.put(nextState);
  };

  const pauseTimer = async () => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    const now = Date.now();
    const totalElapsed = activeTimer.elapsedMs + (activeTimer.startedAtMs ? now - activeTimer.startedAtMs : 0);
    await db.activeTimers.put({
      ...activeTimer,
      status: 'paused',
      elapsedMs: totalElapsed,
      startedAtMs: undefined,
      updatedAt: new Date().toISOString(),
    });
  };

  const resetTimer = async (targetMode: FocusMode = mode, minsOverride?: number) => {
    const durMs =
      minsOverride !== undefined
        ? minsOverride * 60_000
        : targetMode === 'focus'
        ? (customMinutes || 25) * 60_000
        : targetMode === 'short_break'
        ? (settings.shortBreakMinutes || 5) * 60_000
        : (settings.longBreakMinutes || 15) * 60_000;

    setMode(targetMode);
    await db.activeTimers.put({
      id: 'primary',
      sessionKey: createId('fs'),
      ownerTabId: TAB_ID,
      mode: targetMode,
      status: 'idle',
      durationMs: durMs,
      elapsedMs: 0,
      taskId: selectedTaskId || undefined,
      completedSessionsCount: activeTimer?.completedSessionsCount ?? 0,
      updatedAt: new Date().toISOString(),
    });
  };

  const totalSecs = Math.ceil(remainingMs / 1000);
  const displayMins = String(Math.floor(totalSecs / 60)).padStart(2, '0');
  const displaySecs = String(totalSecs % 60).padStart(2, '0');

  const todayMinutes = sessions
    .filter((s) => s.completed && s.mode === 'focus' && s.businessDate === today)
    .reduce((sum, s) => sum + s.actualMinutes, 0);
  const weekMinutes = sessions
    .filter((s) => s.completed && s.mode === 'focus' && isDateWithinRange(s.businessDate, weekStart, today))
    .reduce((sum, s) => sum + s.actualMinutes, 0);

  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Focus Timer"
        description="Timestamp-accurate Pomodoro timer that persists cleanly across page reloads and background tabs."
        actions={
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void db.settings.update('primary', { focusSoundEnabled: !settings.focusSoundEnabled })
            }
          >
            {settings.focusSoundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {settings.focusSoundEnabled ? 'Sound On' : 'Muted'}
          </Button>
        }
      />

      {activeTimer?.status === 'running' && activeTimer.ownerTabId !== TAB_ID && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span className="text-slate-700 dark:text-slate-300">
            This timer is actively coordinated by another browser tab to prevent duplicate notifications.
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await db.activeTimers.update('primary', { ownerTabId: TAB_ID, updatedAt: new Date().toISOString() });
              notifyOtherTabs();
            }}
          >
            Take Control Here
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Circular Timer */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col items-center">
          <div className="flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#151F33] mb-6">
            {(
              [
                { id: 'focus', label: 'Focus' },
                { id: 'short_break', label: 'Short Break' },
                { id: 'long_break', label: 'Long Break' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => void resetTimer(m.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === m.id
                    ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="relative w-64 h-64 flex items-center justify-center">
            {/* Subtle active breathing ring strictly while timer is running */}
            {activeTimer?.status === 'running' && (
              <div
                aria-hidden="true"
                className={`absolute inset-2 rounded-full border-2 animate-ping opacity-15 pointer-events-none ${
                  mode === 'focus' ? 'border-[var(--dailyos-accent)]' : 'border-emerald-500'
                }`}
                style={{ animationDuration: '2.8s' }}
              />
            )}

            <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
              {/* Precision 60-minute radial dial ticks */}
              {Array.from({ length: 60 }, (_, idx) => {
                const angle = (idx * 6 * Math.PI) / 180;
                const isMajor = idx % 5 === 0;
                const innerR = isMajor ? 88 : 91;
                const outerR = 95;
                const x1 = 120 + innerR * Math.cos(angle);
                const y1 = 120 + innerR * Math.sin(angle);
                const x2 = 120 + outerR * Math.cos(angle);
                const y2 = 120 + outerR * Math.sin(angle);
                return (
                  <line
                    key={idx}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    strokeWidth={isMajor ? 1.5 : 0.8}
                    className={isMajor ? 'stroke-slate-300 dark:stroke-slate-700' : 'stroke-slate-200 dark:stroke-slate-800'}
                  />
                );
              })}

              {/* Track circle */}
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                strokeWidth="9"
                className="stroke-slate-100 dark:stroke-slate-800/90"
              />
              {/* Animated progress arc */}
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                stroke={mode === 'focus' ? 'var(--dailyos-accent)' : '#10B981'}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-5xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white">
                {displayMins}:{displaySecs}
              </div>
              <div className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">
                {mode.replace('_', ' ')} · Cycle {(activeTimer?.completedSessionsCount ?? 0) + 1}
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {Math.round(progressRatio * 100)}% elapsed
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            {activeTimer?.status === 'running' ? (
              <Button size="lg" variant="secondary" onClick={() => void pauseTimer()}>
                <Pause className="w-4 h-4" />
                Pause
              </Button>
            ) : (
              <Button size="lg" onClick={() => void startOrResume()}>
                <Play className="w-4 h-4" />
                {activeTimer?.status === 'paused' ? 'Resume' : 'Start Focus'}
              </Button>
            )}
            <Button size="lg" variant="secondary" onClick={() => void resetTimer(mode)}>
              <RotateCcw className="w-4 h-4" />
              Reset
            </Button>
            <Button
              size="lg"
              variant="ghost"
              onClick={() => void resetTimer(mode === 'focus' ? 'short_break' : 'focus')}
              title="Skip to next phase"
            >
              <SkipForward className="w-4 h-4" />
            </Button>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Associate Active Task (Optional)</FieldLabel>
              <Select
                value={selectedTaskId}
                onChange={(e) => {
                  setSelectedTaskId(e.target.value);
                  if (activeTimer) {
                    void db.activeTimers.update('primary', { taskId: e.target.value || undefined });
                  }
                }}
              >
                <option value="">General Deep Work</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Custom Focus Duration (Minutes)</FieldLabel>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Math.max(1, Number(e.target.value) || 25))}
                  className="font-mono"
                />
                <Button size="sm" variant="secondary" onClick={() => void resetTimer('focus', customMinutes)}>
                  Apply
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Totals & Recent Session History */}
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Today&apos;s Focus</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {todayMinutes}m
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Last 7 Days</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {weekMinutes}m
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Recent Completed Sessions
            </h2>
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Complete a focus session to start tracking deep-work analytics.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-80 overflow-y-auto">
                {sessions.slice(0, 12).map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {s.taskTitle || 'General Deep Work'}
                      </div>
                      <div className="text-slate-400 capitalize">
                        {s.businessDate} · {s.mode.replace('_', ' ')}
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-[var(--dailyos-accent)] shrink-0">
                      {s.actualMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
