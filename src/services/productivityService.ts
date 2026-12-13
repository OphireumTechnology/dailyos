import type { DailyOSDatabase } from '../database/database';
import type {
  ApplicationHistory,
  CalendarEvent,
  FocusMode,
  FocusSession,
  Habit,
  HabitLog,
  JobApplication,
  JobApplicationStatus,
  Note,
  Project,
  ProjectMilestone,
  RecurrenceFrequency,
  RecurringTask,
  RecurringTransaction,
  SavingsGoal,
  Subtask,
  Task,
  TaskStatus,
  Transaction,
} from '../types/database';
import {
  addDaysToBusinessDate,
  addMonthsToBusinessDate,
  getTodayBusinessDate,
  getWeekdayOfBusinessDate,
} from '../utilities/dates';
import { createId } from '../utilities/identifiers';
import {
  jobApplicationInputSchema,
  projectInputSchema,
  taskInputSchema,
} from '../utilities/validation';

// =========================================================================
// TASKS & SUBTASKS
// =========================================================================

export async function saveTask(
  db: DailyOSDatabase,
  input: Omit<Task, 'id' | 'archived' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'completedAt'> & {
    id?: string;
    sortOrder?: number;
  }
): Promise<Task> {
  const parsed = taskInputSchema.parse({
    ...input,
    dueDate: input.dueDate || undefined,
    startDate: input.startDate || undefined,
  });
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.tasks.get(input.id) : undefined;
  const count = existing ? existing.sortOrder : await db.tasks.count();

  const record: Task = {
    id: existing?.id ?? createId('task'),
    title: parsed.title,
    description: parsed.description,
    priority: parsed.priority,
    status: parsed.status,
    dueDate: parsed.dueDate || undefined,
    dueTime: parsed.dueTime || undefined,
    startDate: parsed.startDate || undefined,
    projectId: parsed.projectId || undefined,
    tags: parsed.tags,
    estimatedMinutes: parsed.estimatedMinutes,
    recurrenceId: existing?.recurrenceId,
    archived: existing?.archived ?? false,
    sortOrder: input.sortOrder ?? count,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    completedAt:
      parsed.status === 'completed'
        ? existing?.completedAt ?? nowIso
        : undefined,
  };

  await db.tasks.put(record);
  return record;
}

export async function setTaskStatus(
  db: DailyOSDatabase,
  taskId: string,
  status: TaskStatus
): Promise<Task> {
  const existing = await db.tasks.get(taskId);
  if (!existing) throw new Error('Task not found.');
  const nowIso = new Date().toISOString();
  const updated: Task = {
    ...existing,
    status,
    updatedAt: nowIso,
    completedAt: status === 'completed' ? nowIso : undefined,
  };
  await db.tasks.put(updated);
  return updated;
}

export async function duplicateTask(db: DailyOSDatabase, taskId: string): Promise<Task> {
  const existing = await db.tasks.get(taskId);
  if (!existing) throw new Error('Task not found.');
  const nowIso = new Date().toISOString();
  const newId = createId('task');
  const copy: Task = {
    ...existing,
    id: newId,
    title: `${existing.title} (Copy)`,
    status: 'todo',
    completedAt: undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const subs = await db.subtasks.where('taskId').equals(taskId).toArray();
  await db.transaction('rw', [db.tasks, db.subtasks], async () => {
    await db.tasks.put(copy);
    for (const s of subs) {
      await db.subtasks.put({
        ...s,
        id: createId('sub'),
        taskId: newId,
        completed: false,
        createdAt: nowIso,
      });
    }
  });
  return copy;
}

export async function archiveTask(
  db: DailyOSDatabase,
  taskId: string,
  archived = true
): Promise<void> {
  await db.tasks.update(taskId, {
    archived,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteTask(db: DailyOSDatabase, taskId: string): Promise<void> {
  await db.transaction('rw', [db.tasks, db.subtasks], async () => {
    await db.subtasks.where('taskId').equals(taskId).delete();
    await db.tasks.delete(taskId);
  });
}

function advanceTaskRecurrenceDate(dateStr: string, frequency: RecurrenceFrequency): string {
  switch (frequency) {
    case 'daily':
      return addDaysToBusinessDate(dateStr, 1);
    case 'weekly':
      return addDaysToBusinessDate(dateStr, 7);
    case 'biweekly':
      return addDaysToBusinessDate(dateStr, 14);
    case 'monthly':
      return addMonthsToBusinessDate(dateStr, 1);
    case 'quarterly':
      return addMonthsToBusinessDate(dateStr, 3);
    case 'annually':
      return addMonthsToBusinessDate(dateStr, 12);
    default:
      return addDaysToBusinessDate(dateStr, 7);
  }
}

export async function saveRecurringTask(
  db: DailyOSDatabase,
  input: Omit<RecurringTask, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<RecurringTask> {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Recurring task title is required.');
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.recurringTasks.get(input.id) : undefined;
  const record: RecurringTask = {
    ...input,
    id: existing?.id ?? createId('rtask'),
    title: cleanTitle,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.recurringTasks.put(record);
  return record;
}

export async function toggleRecurringTask(db: DailyOSDatabase, id: string): Promise<void> {
  const existing = await db.recurringTasks.get(id);
  if (!existing) return;
  await db.recurringTasks.update(id, {
    active: !existing.active,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteRecurringTask(db: DailyOSDatabase, id: string): Promise<void> {
  await db.recurringTasks.delete(id);
}

/**
 * Generates due tasks from active recurring task definitions without duplicating
 * existing occurrences for the same recurrenceId + dueDate.
 */
export async function processDueRecurringTasks(
  db: DailyOSDatabase,
  referenceDate?: string
): Promise<number> {
  const today = referenceDate ?? getTodayBusinessDate();
  const defs = await db.recurringTasks.filter((r) => r.active).toArray();
  let createdCount = 0;

  for (const def of defs) {
    let nextDate = def.nextDueDate;
    let safety = 0;
    while (nextDate <= today && safety < 6) {
      safety++;
      const alreadyExists = await db.tasks
        .filter((t) => t.recurrenceId === def.id && t.dueDate === nextDate)
        .first();
      if (!alreadyExists) {
        const nowIso = new Date().toISOString();
        const sortOrder = await db.tasks.count();
        await db.tasks.put({
          id: createId('task'),
          title: def.title,
          description: def.description,
          priority: def.priority,
          status: 'todo',
          dueDate: nextDate,
          projectId: def.projectId,
          tags: def.tags,
          recurrenceId: def.id,
          archived: false,
          sortOrder,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        createdCount++;
      }
      nextDate = advanceTaskRecurrenceDate(nextDate, def.frequency);
    }
    if (nextDate !== def.nextDueDate) {
      await db.recurringTasks.update(def.id, {
        nextDueDate: nextDate,
        updatedAt: new Date().toISOString(),
      });
    }
  }
  return createdCount;
}

export async function addSubtask(db: DailyOSDatabase, taskId: string, title: string): Promise<Subtask> {
  const clean = title.trim();
  if (!clean) throw new Error('Subtask title cannot be empty.');
  const count = await db.subtasks.where('taskId').equals(taskId).count();
  const sub: Subtask = {
    id: createId('sub'),
    taskId,
    title: clean,
    completed: false,
    sortOrder: count,
    createdAt: new Date().toISOString(),
  };
  await db.subtasks.put(sub);
  return sub;
}

export async function toggleSubtask(db: DailyOSDatabase, subtaskId: string): Promise<void> {
  const sub = await db.subtasks.get(subtaskId);
  if (!sub) return;
  await db.subtasks.update(subtaskId, { completed: !sub.completed });
}

export async function deleteSubtask(db: DailyOSDatabase, subtaskId: string): Promise<void> {
  await db.subtasks.delete(subtaskId);
}

// =========================================================================
// PROJECTS & MILESTONES
// =========================================================================

export interface ProjectStats {
  totalEligibleTasks: number;
  completedEligibleTasks: number;
  progressPercent: number;
  actualExpensesMinor: number;
  linkedIncomeMinor: number;
  budgetRemainingMinor: number;
}

/**
 * Project completion = completed eligible tasks / total eligible tasks (excluding cancelled tasks).
 * Actual expenses = sum of posted expense transactions linked to projectId.
 */
export function calculateProjectStats(
  project: Project,
  tasks: Task[],
  transactions: Transaction[]
): ProjectStats {
  const eligibleTasks = tasks.filter(
    (t) => t.projectId === project.id && !t.archived && t.status !== 'cancelled'
  );
  const completedEligibleTasks = eligibleTasks.filter((t) => t.status === 'completed').length;
  const totalEligibleTasks = eligibleTasks.length;
  const progressPercent =
    totalEligibleTasks === 0
      ? 0
      : Math.round((completedEligibleTasks / totalEligibleTasks) * 100);

  let actualExpensesMinor = 0;
  let linkedIncomeMinor = 0;
  for (const tx of transactions) {
    if (tx.projectId !== project.id || tx.status !== 'posted') continue;
    if (tx.type === 'expense') actualExpensesMinor += tx.amountMinor;
    if (tx.type === 'income') linkedIncomeMinor += tx.amountMinor;
  }

  return {
    totalEligibleTasks,
    completedEligibleTasks,
    progressPercent,
    actualExpensesMinor,
    linkedIncomeMinor,
    budgetRemainingMinor: project.estimatedBudgetMinor - actualExpensesMinor,
  };
}

export async function saveProject(
  db: DailyOSDatabase,
  input: Omit<Project, 'id' | 'archived' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Project> {
  const parsed = projectInputSchema.parse({
    ...input,
    startDate: input.startDate || undefined,
    deadline: input.deadline || undefined,
  });
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.projects.get(input.id) : undefined;
  const record: Project = {
    id: existing?.id ?? createId('proj'),
    ...parsed,
    startDate: parsed.startDate || undefined,
    deadline: parsed.deadline || undefined,
    archived: existing?.archived ?? false,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.projects.put(record);
  return record;
}

export async function saveMilestone(
  db: DailyOSDatabase,
  projectId: string,
  title: string,
  dueDate?: string
): Promise<ProjectMilestone> {
  const clean = title.trim();
  if (!clean) throw new Error('Milestone title is required.');
  const ms: ProjectMilestone = {
    id: createId('ms'),
    projectId,
    title: clean,
    dueDate: dueDate || undefined,
    completed: false,
    createdAt: new Date().toISOString(),
  };
  await db.milestones.put(ms);
  return ms;
}

export async function toggleMilestone(db: DailyOSDatabase, milestoneId: string): Promise<void> {
  const ms = await db.milestones.get(milestoneId);
  if (!ms) return;
  const next = !ms.completed;
  await db.milestones.update(milestoneId, {
    completed: next,
    completedAt: next ? new Date().toISOString() : undefined,
  });
}

// =========================================================================
// NOTES
// =========================================================================

export async function saveNote(
  db: DailyOSDatabase,
  input: Omit<Note, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Note> {
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.notes.get(input.id) : undefined;
  const record: Note = {
    ...input,
    id: existing?.id ?? createId('note'),
    title: input.title.trim() || 'Untitled Note',
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.notes.put(record);
  return record;
}

export async function trashNote(db: DailyOSDatabase, noteId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.notes.update(noteId, { trashed: true, trashedAt: nowIso, pinned: false, updatedAt: nowIso });
}

export async function restoreNote(db: DailyOSDatabase, noteId: string): Promise<void> {
  await db.notes.update(noteId, { trashed: false, trashedAt: undefined, updatedAt: new Date().toISOString() });
}

export async function permanentlyDeleteNote(db: DailyOSDatabase, noteId: string): Promise<void> {
  await db.notes.delete(noteId);
}

// =========================================================================
// JOB APPLICATIONS & FUNNEL ANALYTICS
// =========================================================================

const INTERVIEW_STAGES: JobApplicationStatus[] = [
  'initial_interview',
  'technical_interview',
  'final_interview',
];

const OFFER_STAGES: JobApplicationStatus[] = ['offer_received', 'hired'];

export interface JobAnalytics {
  totalSubmitted: number; // Excludes 'saved'
  savedCount: number;
  activeCount: number;
  reachedInterviewCount: number;
  reachedOfferCount: number;
  hiredCount: number;
  rejectedCount: number;
  interviewConversionRate: number | null;
  offerConversionRate: number | null;
}

/**
 * Calculates conversion rates from historical stage progression,
 * never counting 'saved' jobs as submitted applications.
 */
export function calculateJobAnalytics(
  applications: JobApplication[],
  history: ApplicationHistory[]
): JobAnalytics {
  const historyByApp = new Map<string, Set<JobApplicationStatus>>();
  for (const h of history) {
    if (!historyByApp.has(h.applicationId)) historyByApp.set(h.applicationId, new Set());
    historyByApp.get(h.applicationId)!.add(h.toStatus);
  }

  let totalSubmitted = 0;
  let savedCount = 0;
  let activeCount = 0;
  let reachedInterviewCount = 0;
  let reachedOfferCount = 0;
  let hiredCount = 0;
  let rejectedCount = 0;

  for (const app of applications) {
    const stages = new Set<JobApplicationStatus>(historyByApp.get(app.id) ?? []);
    stages.add(app.status);

    if (app.status === 'saved' && stages.size === 1) {
      savedCount++;
      continue;
    }

    totalSubmitted++;
    if (!['rejected', 'withdrawn', 'hired', 'saved'].includes(app.status)) {
      activeCount++;
    }
    if (app.status === 'hired') hiredCount++;
    if (app.status === 'rejected') rejectedCount++;

    if (INTERVIEW_STAGES.some((s) => stages.has(s)) || OFFER_STAGES.some((s) => stages.has(s))) {
      reachedInterviewCount++;
    }
    if (OFFER_STAGES.some((s) => stages.has(s))) {
      reachedOfferCount++;
    }
  }

  const interviewConversionRate =
    totalSubmitted === 0 ? null : Number(((reachedInterviewCount / totalSubmitted) * 100).toFixed(1));
  const offerConversionRate =
    totalSubmitted === 0 ? null : Number(((reachedOfferCount / totalSubmitted) * 100).toFixed(1));

  return {
    totalSubmitted,
    savedCount,
    activeCount,
    reachedInterviewCount,
    reachedOfferCount,
    hiredCount,
    rejectedCount,
    interviewConversionRate,
    offerConversionRate,
  };
}

export async function saveJobApplication(
  db: DailyOSDatabase,
  input: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<JobApplication> {
  const parsed = jobApplicationInputSchema.parse({
    ...input,
    applicationDate: input.applicationDate || undefined,
    interviewDate: input.interviewDate || undefined,
    followUpDate: input.followUpDate || undefined,
    recruiterEmail: input.recruiterEmail || undefined,
  });

  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.jobApplications.get(input.id) : undefined;
  const record: JobApplication = {
    id: existing?.id ?? createId('job'),
    ...parsed,
    applicationDate: parsed.applicationDate || undefined,
    interviewDate: parsed.interviewDate || undefined,
    followUpDate: parsed.followUpDate || undefined,
    recruiterEmail: parsed.recruiterEmail || undefined,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await db.transaction('rw', [db.jobApplications, db.applicationHistory], async () => {
    await db.jobApplications.put(record);
    if (!existing || existing.status !== record.status) {
      await db.applicationHistory.put({
        id: createId('hist'),
        applicationId: record.id,
        fromStatus: existing?.status,
        toStatus: record.status,
        changedAt: nowIso,
      });
    }
  });

  return record;
}

export async function updateJobApplicationStatus(
  db: DailyOSDatabase,
  applicationId: string,
  status: JobApplicationStatus,
  note?: string
): Promise<void> {
  const existing = await db.jobApplications.get(applicationId);
  if (!existing || existing.status === status) return;
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.jobApplications, db.applicationHistory], async () => {
    await db.jobApplications.update(applicationId, { status, updatedAt: nowIso });
    await db.applicationHistory.put({
      id: createId('hist'),
      applicationId,
      fromStatus: existing.status,
      toStatus: status,
      note,
      changedAt: nowIso,
    });
  });
}

export async function deleteJobApplication(db: DailyOSDatabase, id: string): Promise<void> {
  await db.transaction('rw', [db.jobApplications, db.applicationHistory], async () => {
    await db.applicationHistory.where('applicationId').equals(id).delete();
    await db.jobApplications.delete(id);
  });
}

// =========================================================================
// HABITS & STREAKS
// =========================================================================

export interface HabitStats {
  currentStreak: number;
  longestStreak: number;
  weeklyCompletionRate: number;
  monthlyCompletionRate: number;
  todayValue: number;
  todayCompleted: boolean;
}

function isHabitScheduledOn(habit: Habit, dateStr: string): boolean {
  if (dateStr < habit.startDate) return false;
  if (habit.frequency === 'daily') return true;
  const dow = getWeekdayOfBusinessDate(dateStr);
  return habit.scheduledWeekdays.includes(dow);
}

/**
 * Calculates current streak, longest streak, weekly & monthly completion strictly
 * honoring scheduled weekdays and business dates.
 */
export function calculateHabitStats(
  habit: Habit,
  logs: HabitLog[],
  referenceDate?: string
): HabitStats {
  const today = referenceDate ?? getTodayBusinessDate();
  const logMap = new Map<string, HabitLog>();
  for (const log of logs) {
    if (log.habitId === habit.id) {
      logMap.set(log.businessDate, log);
    }
  }

  const todayLog = logMap.get(today);
  const todayValue = todayLog?.value ?? 0;
  const todayCompleted = Boolean(todayLog?.completed);

  // Current streak: walk backwards from today (if today isn't completed yet, allow streak up through yesterday)
  let currentStreak = 0;
  let cursor = today;
  if (isHabitScheduledOn(habit, today) && !todayCompleted) {
    cursor = addDaysToBusinessDate(today, -1);
  }
  for (let i = 0; i < 365; i++) {
    if (cursor < habit.startDate) break;
    if (isHabitScheduledOn(habit, cursor)) {
      const log = logMap.get(cursor);
      if (log?.completed) {
        currentStreak++;
      } else {
        break;
      }
    }
    cursor = addDaysToBusinessDate(cursor, -1);
  }

  // Longest streak across startDate..today
  let longestStreak = 0;
  let running = 0;
  const earliest = addDaysToBusinessDate(today, -365);
  let scan = habit.startDate > earliest ? habit.startDate : earliest;
  while (scan <= today) {
    if (isHabitScheduledOn(habit, scan)) {
      if (logMap.get(scan)?.completed) {
        running++;
        if (running > longestStreak) longestStreak = running;
      } else {
        running = 0;
      }
    }
    scan = addDaysToBusinessDate(scan, 1);
  }

  // Weekly & Monthly rates
  const computeWindowRate = (days: number) => {
    let scheduled = 0;
    let completed = 0;
    for (let i = 0; i < days; i++) {
      const d = addDaysToBusinessDate(today, -i);
      if (isHabitScheduledOn(habit, d)) {
        scheduled++;
        if (logMap.get(d)?.completed) completed++;
      }
    }
    return scheduled === 0 ? 0 : Math.round((completed / scheduled) * 100);
  };

  return {
    currentStreak,
    longestStreak,
    weeklyCompletionRate: computeWindowRate(7),
    monthlyCompletionRate: computeWindowRate(30),
    todayValue,
    todayCompleted,
  };
}

export async function logHabitProgress(
  db: DailyOSDatabase,
  habitId: string,
  businessDate: string,
  value: number
): Promise<HabitLog> {
  const habit = await db.habits.get(habitId);
  if (!habit) throw new Error('Habit not found.');

  const clampedValue = Math.max(0, value);
  const completed = clampedValue >= habit.dailyTarget;
  const nowIso = new Date().toISOString();

  const existing = await db.habitLogs
    .where('[habitId+businessDate]')
    .equals([habitId, businessDate])
    .first();

  const record: HabitLog = {
    id: existing?.id ?? createId('hlog'),
    habitId,
    businessDate,
    value: clampedValue,
    completed,
    updatedAt: nowIso,
  };
  await db.habitLogs.put(record);
  return record;
}

export async function saveHabit(
  db: DailyOSDatabase,
  input: Omit<Habit, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Habit> {
  if (!input.name.trim()) throw new Error('Habit name is required.');
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.habits.get(input.id) : undefined;
  const record: Habit = {
    ...input,
    id: existing?.id ?? createId('hab'),
    name: input.name.trim(),
    dailyTarget: Math.max(1, input.dailyTarget),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.habits.put(record);
  return record;
}

export async function deleteHabit(db: DailyOSDatabase, habitId: string): Promise<void> {
  await db.transaction('rw', [db.habits, db.habitLogs], async () => {
    await db.habitLogs.where('habitId').equals(habitId).delete();
    await db.habits.delete(habitId);
  });
}

// =========================================================================
// FOCUS TIMER SESSIONS (Duplicate-Safe)
// =========================================================================

export async function recordFocusSession(
  db: DailyOSDatabase,
  input: {
    sessionKey: string;
    mode: FocusMode;
    plannedMinutes: number;
    actualMinutes: number;
    taskId?: string;
    taskTitle?: string;
    startedAt: string;
    completedAt: string;
    businessDate: string;
    completed: boolean;
  }
): Promise<{ session: FocusSession; duplicate: boolean }> {
  const existing = await db.focusSessions.where('sessionKey').equals(input.sessionKey).first();
  if (existing) {
    return { session: existing, duplicate: true };
  }
  const session: FocusSession = {
    id: createId('foc'),
    ...input,
  };
  await db.focusSessions.put(session);
  return { session, duplicate: false };
}

// =========================================================================
// CALENDAR PERSONAL EVENTS
// =========================================================================

export async function saveCalendarEvent(
  db: DailyOSDatabase,
  input: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<CalendarEvent> {
  if (!input.title.trim()) throw new Error('Event title is required.');
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.events.get(input.id) : undefined;
  const record: CalendarEvent = {
    ...input,
    id: existing?.id ?? createId('evt'),
    title: input.title.trim(),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.events.put(record);
  return record;
}

export async function deleteCalendarEvent(db: DailyOSDatabase, eventId: string): Promise<void> {
  await db.events.delete(eventId);
}

export type UnifiedCalendarKind =
  | 'task'
  | 'project'
  | 'interview'
  | 'followup'
  | 'bill'
  | 'savings'
  | 'habit'
  | 'event';

export interface UnifiedCalendarItem {
  id: string;
  date: string;
  time?: string;
  title: string;
  kind: UnifiedCalendarKind;
  color: string;
  route: string;
  sourceId: string;
}

/**
 * Pure dynamic calendar aggregator across all DailyOS modules without duplicating source records.
 */
export function buildUnifiedCalendarItems(params: {
  tasks: Task[];
  projects: Project[];
  jobApplications: JobApplication[];
  recurringTransactions: RecurringTransaction[];
  savingsGoals: SavingsGoal[];
  events: CalendarEvent[];
  habits?: Habit[];
  habitWindowStart?: string;
  habitWindowEnd?: string;
}): UnifiedCalendarItem[] {
  const items: UnifiedCalendarItem[] = [];

  for (const t of params.tasks) {
    if (t.dueDate && !t.archived && t.status !== 'cancelled') {
      items.push({
        id: `t_${t.id}`,
        date: t.dueDate,
        time: t.dueTime,
        title: `${t.status === 'completed' ? '✓ ' : ''}${t.title}`,
        kind: 'task',
        color: '#2563EB',
        route: '/tasks',
        sourceId: t.id,
      });
    }
  }

  for (const p of params.projects) {
    if (p.deadline && !p.archived) {
      items.push({
        id: `p_${p.id}`,
        date: p.deadline,
        title: `Project Deadline: ${p.name}`,
        kind: 'project',
        color: '#7C3AED',
        route: '/projects',
        sourceId: p.id,
      });
    }
  }

  for (const j of params.jobApplications) {
    if (j.interviewDate && !['rejected', 'withdrawn'].includes(j.status)) {
      items.push({
        id: `ji_${j.id}`,
        date: j.interviewDate,
        time: j.interviewTime,
        title: `Interview: ${j.company} (${j.jobTitle})`,
        kind: 'interview',
        color: '#0891B2',
        route: '/applications',
        sourceId: j.id,
      });
    }
    if (j.followUpDate && !['rejected', 'withdrawn', 'hired'].includes(j.status)) {
      items.push({
        id: `jf_${j.id}`,
        date: j.followUpDate,
        title: `Follow-up: ${j.company}`,
        kind: 'followup',
        color: '#0EA5E9',
        route: '/applications',
        sourceId: j.id,
      });
    }
  }

  for (const r of params.recurringTransactions) {
    if (r.status === 'active') {
      items.push({
        id: `r_${r.id}`,
        date: r.nextDueDate,
        title: `${r.type === 'income' ? 'Income' : 'Bill'}: ${r.name}`,
        kind: 'bill',
        color: r.type === 'income' ? '#10B981' : '#EF4444',
        route: '/recurring',
        sourceId: r.id,
      });
    }
  }

  for (const g of params.savingsGoals) {
    if (g.targetDate && g.status === 'active') {
      items.push({
        id: `g_${g.id}`,
        date: g.targetDate,
        title: `Savings Goal Target: ${g.name}`,
        kind: 'savings',
        color: '#10B981',
        route: '/savings',
        sourceId: g.id,
      });
    }
  }

  for (const e of params.events) {
    items.push({
      id: `e_${e.id}`,
      date: e.eventDate,
      time: e.startTime,
      title: e.title,
      kind: 'event',
      color: e.color || '#4F46E5',
      route: '/calendar',
      sourceId: e.id,
    });
  }

  // Project active habit schedules within requested window (capped safely to <= 62 days)
  if (params.habits && params.habits.length > 0 && params.habitWindowStart && params.habitWindowEnd) {
    const activeHabits = params.habits.filter((h) => h.active);
    let cursor = params.habitWindowStart;
    let guard = 0;
    while (cursor <= params.habitWindowEnd && guard < 62) {
      guard++;
      for (const h of activeHabits) {
        if (isHabitScheduledOn(h, cursor)) {
          items.push({
            id: `h_${h.id}_${cursor}`,
            date: cursor,
            title: `Habit: ${h.name}`,
            kind: 'habit',
            color: h.color || '#10B981',
            route: '/habits',
            sourceId: h.id,
          });
        }
      }
      cursor = addDaysToBusinessDate(cursor, 1);
    }
  }

  return items.sort(
    (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')
  );
}

