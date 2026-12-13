import Dexie, { type Table } from 'dexie';
import type {
  ActivityLog,
  ActiveTimerState,
  AppNotification,
  ApplicationHistory,
  AppSettings,
  Budget,
  CalendarEvent,
  FinancialAccount,
  FinancialCategory,
  FocusSession,
  Habit,
  HabitLog,
  JobApplication,
  Note,
  Project,
  ProjectMilestone,
  RecurringOccurrence,
  RecurringTask,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  Subtask,
  Task,
  Transaction,
  UserProfile,
  WorkspaceType,
} from '../types/database';

export const SCHEMA_VERSION = 1;

export class DailyOSDatabase extends Dexie {
  profiles!: Table<UserProfile, string>;
  settings!: Table<AppSettings, string>;
  accounts!: Table<FinancialAccount, string>;
  categories!: Table<FinancialCategory, string>;
  transactions!: Table<Transaction, string>;
  recurringTransactions!: Table<RecurringTransaction, string>;
  recurringOccurrences!: Table<RecurringOccurrence, string>;
  budgets!: Table<Budget, string>;
  savingsGoals!: Table<SavingsGoal, string>;
  savingsContributions!: Table<SavingsContribution, string>;
  tasks!: Table<Task, string>;
  subtasks!: Table<Subtask, string>;
  recurringTasks!: Table<RecurringTask, string>;
  notes!: Table<Note, string>;
  projects!: Table<Project, string>;
  milestones!: Table<ProjectMilestone, string>;
  jobApplications!: Table<JobApplication, string>;
  applicationHistory!: Table<ApplicationHistory, string>;
  events!: Table<CalendarEvent, string>;
  habits!: Table<Habit, string>;
  habitLogs!: Table<HabitLog, string>;
  focusSessions!: Table<FocusSession, string>;
  activeTimers!: Table<ActiveTimerState, string>;
  notifications!: Table<AppNotification, string>;
  activityLogs!: Table<ActivityLog, string>;

  constructor(databaseName: string) {
    super(databaseName);

    this.version(SCHEMA_VERSION).stores({
      profiles: 'id',
      settings: 'id',
      accounts: 'id, type, archived, includeInAvailableBalance',
      categories: 'id, kind, archived, name',
      transactions:
        'id, type, status, accountId, destinationAccountId, categoryId, projectId, transactionDate, [accountId+transactionDate], [type+transactionDate], recurrenceId, occurrenceKey',
      recurringTransactions: 'id, status, type, accountId, categoryId, nextDueDate',
      recurringOccurrences: 'id, recurrenceId, occurrenceDate, &[recurrenceId+occurrenceDate], &occurrenceKey, status',
      budgets: 'id, period, categoryId, active',
      savingsGoals: 'id, status, linkedAccountId, targetDate',
      savingsContributions: 'id, goalId, contributionDate, linkedTransactionId',
      tasks: 'id, status, priority, dueDate, projectId, [projectId+status], archived, recurrenceId',
      subtasks: 'id, taskId, sortOrder',
      recurringTasks: 'id, active, nextDueDate, projectId',
      notes: 'id, category, pinned, favorite, archived, trashed, updatedAt',
      projects: 'id, status, priority, deadline, archived',
      milestones: 'id, projectId, dueDate, completed',
      jobApplications: 'id, status, source, workArrangement, applicationDate, interviewDate, followUpDate',
      applicationHistory: 'id, applicationId, changedAt',
      events: 'id, eventDate',
      habits: 'id, active, startDate',
      habitLogs: 'id, habitId, businessDate, &[habitId+businessDate]',
      focusSessions: 'id, &sessionKey, mode, taskId, businessDate, completed',
      activeTimers: 'id',
      notifications: 'id, &dedupeKey, category, read, dismissed, createdAt',
      activityLogs: 'id, module, createdAt',
    });
  }
}

const dbInstances: Record<WorkspaceType, DailyOSDatabase> = {
  personal: new DailyOSDatabase('dailyos_personal'),
  demo: new DailyOSDatabase('dailyos_demo'),
};

export function getDatabase(workspace: WorkspaceType): DailyOSDatabase {
  return dbInstances[workspace];
}

export function createIsolatedDatabase(name: string): DailyOSDatabase {
  return new DailyOSDatabase(name);
}

export function getAllTables(db: DailyOSDatabase): Table[] {
  return [
    db.profiles,
    db.settings,
    db.accounts,
    db.categories,
    db.transactions,
    db.recurringTransactions,
    db.recurringOccurrences,
    db.budgets,
    db.savingsGoals,
    db.savingsContributions,
    db.tasks,
    db.subtasks,
    db.recurringTasks,
    db.notes,
    db.projects,
    db.milestones,
    db.jobApplications,
    db.applicationHistory,
    db.events,
    db.habits,
    db.habitLogs,
    db.focusSessions,
    db.activeTimers,
    db.notifications,
    db.activityLogs,
  ];
}

export async function clearAllTables(db: DailyOSDatabase): Promise<void> {
  const tables = getAllTables(db);
  await db.transaction('rw', tables, async () => {
    for (const table of tables) {
      await table.clear();
    }
  });
}
