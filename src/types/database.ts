export type WorkspaceType = 'personal' | 'demo';

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentColor = 'blue' | 'indigo' | 'violet' | 'emerald' | 'cyan';

export type AccountType = 'cash' | 'bank' | 'digital_wallet' | 'savings' | 'other';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type TransactionStatus = 'posted' | 'pending' | 'cancelled';
export type CategoryKind = 'income' | 'expense';

export type RecurrenceFrequency =
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'annually';

export type RecurringStatus = 'active' | 'paused' | 'cancelled';
export type OccurrenceStatus = 'pending' | 'paid' | 'skipped';

export type BudgetPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';
export type SavingsGoalStatus = 'active' | 'completed' | 'archived';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'completed' | 'cancelled';
export type TaskViewMode = 'list' | 'kanban' | 'today' | 'upcoming' | 'overdue' | 'completed';

export type ProjectStatus =
  | 'planning'
  | 'development'
  | 'testing'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

export type JobSource =
  | 'LinkedIn'
  | 'Indeed'
  | 'JobStreet'
  | 'OnlineJobs.ph'
  | 'Company Website'
  | 'Referral'
  | 'Other';

export type WorkArrangement = 'remote' | 'hybrid' | 'onsite';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'freelance' | 'internship';

export type JobApplicationStatus =
  | 'saved'
  | 'applied'
  | 'screening'
  | 'assessment'
  | 'initial_interview'
  | 'technical_interview'
  | 'final_interview'
  | 'offer_received'
  | 'hired'
  | 'rejected'
  | 'withdrawn';

export type FocusMode = 'focus' | 'short_break' | 'long_break';

export type NotificationCategory =
  | 'task'
  | 'bill'
  | 'budget'
  | 'interview'
  | 'savings'
  | 'habit'
  | 'focus'
  | 'backup'
  | 'system';

// 01. profiles
export interface UserProfile {
  id: string;
  displayName: string;
  initials: string;
  avatarDataUrl?: string;
  language: string;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

// 02. settings
export interface AppSettings {
  id: string;
  currency: string;
  locale: string;
  timezone: string;
  timeFormat: '12h' | '24h';
  weekStartDay: 0 | 1; // 0 = Sunday, 1 = Monday
  financialMonthStartDay: number; // 1-28
  theme: ThemeMode;
  accentColor: AccentColor;
  compactMode: boolean;
  sidebarCollapsed: boolean;
  privacyMode: boolean;
  defaultAccountId?: string;
  defaultExpenseCategoryId?: string;
  monthlyIncomeTargetMinor: number;
  dailyBudgetMinor: number;
  monthlyBudgetMinor: number;
  defaultTaskPriority: TaskPriority;
  defaultTaskView: TaskViewMode;
  workStartTime: string; // HH:mm
  workEndTime: string; // HH:mm
  focusDurationMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  focusSoundEnabled: boolean;
  browserNotificationsEnabled: boolean;
  notificationPrefs: {
    tasks: boolean;
    bills: boolean;
    budgets: boolean;
    interviews: boolean;
    habits: boolean;
    focus: boolean;
  };
  dashboardWidgets: {
    financialSummary: boolean;
    productivitySummary: boolean;
    incomeVsExpense: boolean;
    categoryDonut: boolean;
    dailyTrend: boolean;
    netSavingsTrend: boolean;
    taskCompletion: boolean;
    projectProgress: boolean;
    habitHeatmap: boolean;
    recentTransactions: boolean;
    upcomingBills: boolean;
    todayTasks: boolean;
    recentNotes: boolean;
    upcomingInterviews: boolean;
    activeProjects: boolean;
    financialAlerts: boolean;
  };
  lastBackupAt?: string;
  updatedAt: string;
}

// 03. accounts
export interface FinancialAccount {
  id: string;
  name: string;
  type: AccountType;
  openingBalanceMinor: number;
  currency: string;
  color: string;
  icon: string;
  description?: string;
  includeInAvailableBalance: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

// 04. categories
export interface FinancialCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  isDefault: boolean;
  archived: boolean;
  createdAt: string;
}

// 05. transactions
export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amountMinor: number; // Positive integer in minor units (centavos)
  currency: string;
  accountId: string;
  destinationAccountId?: string;
  categoryId?: string;
  projectId?: string;
  merchant?: string;
  description: string;
  paymentMethod?: string;
  transactionDate: string; // YYYY-MM-DD business date
  transactionTime?: string; // HH:mm
  tags: string[];
  notes?: string;
  recurrenceId?: string;
  occurrenceKey?: string;
  createdAt: string;
  updatedAt: string;
}

// 06. recurringTransactions
export interface RecurringTransaction {
  id: string;
  name: string;
  amountMinor: number;
  currency: string;
  type: 'income' | 'expense';
  accountId: string;
  categoryId: string;
  startDate: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  endDate?: string;
  frequency: RecurrenceFrequency;
  reminderDays: number;
  autoPost: boolean;
  status: RecurringStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// 07. recurringOccurrences
export interface RecurringOccurrence {
  id: string;
  recurrenceId: string;
  occurrenceDate: string; // YYYY-MM-DD
  occurrenceKey: string; // `${recurrenceId}:${occurrenceDate}`
  status: OccurrenceStatus;
  transactionId?: string;
  processedAt?: string;
  createdAt: string;
}

// 08. budgets
export interface Budget {
  id: string;
  name: string;
  amountMinor: number;
  period: BudgetPeriod;
  startDate?: string; // YYYY-MM-DD for custom
  endDate?: string; // YYYY-MM-DD for custom
  categoryId?: string; // undefined = overall budget
  warningThreshold: number; // default 70
  criticalThreshold: number; // default 90
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

// 09. savingsGoals
export interface SavingsGoal {
  id: string;
  name: string;
  targetAmountMinor: number;
  targetDate?: string; // YYYY-MM-DD
  linkedAccountId?: string;
  icon: string;
  color: string;
  description?: string;
  status: SavingsGoalStatus;
  createdAt: string;
  updatedAt: string;
}

// 10. savingsContributions
export interface SavingsContribution {
  id: string;
  goalId: string;
  amountMinor: number; // Positive for deposit, negative for withdrawal
  type: 'contribution' | 'withdrawal';
  mode: 'linked_transfer' | 'manual_allocation';
  sourceAccountId?: string;
  linkedTransactionId?: string;
  contributionDate: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
}

// 11. tasks
export interface Task {
  id: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  startDate?: string; // YYYY-MM-DD
  projectId?: string;
  tags: string[];
  estimatedMinutes?: number;
  recurrenceId?: string;
  archived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

// 12. subtasks
export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  sortOrder: number;
  createdAt: string;
}

// 13. recurringTasks
export interface RecurringTask {
  id: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  projectId?: string;
  tags: string[];
  frequency: RecurrenceFrequency;
  nextDueDate: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

// 14. notes
export interface Note {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  color: string;
  pinned: boolean;
  favorite: boolean;
  archived: boolean;
  trashed: boolean;
  trashedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// 15. projects
export interface Project {
  id: string;
  name: string;
  description?: string;
  clientName?: string;
  category: string;
  startDate?: string; // YYYY-MM-DD
  deadline?: string; // YYYY-MM-DD
  status: ProjectStatus;
  priority: TaskPriority;
  estimatedBudgetMinor: number;
  contractValueMinor: number;
  repositoryUrl?: string;
  websiteUrl?: string;
  notes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

// 16. milestones
export interface ProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  dueDate?: string;
  completed: boolean;
  completedAt?: string;
  createdAt: string;
}

// 17. jobApplications
export interface JobApplication {
  id: string;
  company: string;
  jobTitle: string;
  jobDescription?: string;
  jobUrl?: string;
  source: JobSource;
  employmentType: EmploymentType;
  workArrangement: WorkArrangement;
  location?: string;
  currency: string;
  expectedSalaryMinor?: number;
  applicationDate?: string; // YYYY-MM-DD
  recruiterName?: string;
  recruiterEmail?: string;
  interviewDate?: string; // YYYY-MM-DD
  interviewTime?: string; // HH:mm
  interviewUrl?: string;
  followUpDate?: string; // YYYY-MM-DD
  status: JobApplicationStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// 18. applicationHistory
export interface ApplicationHistory {
  id: string;
  applicationId: string;
  fromStatus?: JobApplicationStatus;
  toStatus: JobApplicationStatus;
  note?: string;
  changedAt: string;
}

// 19. events
export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  eventDate: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  allDay: boolean;
  color: string;
  location?: string;
  reminderMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

// 20. habits
export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  description?: string;
  frequency: 'daily' | 'scheduled';
  scheduledWeekdays: number[]; // 0 (Sun) - 6 (Sat)
  dailyTarget: number;
  unit: string;
  startDate: string; // YYYY-MM-DD
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

// 21. habitLogs
export interface HabitLog {
  id: string;
  habitId: string;
  businessDate: string; // YYYY-MM-DD
  value: number;
  completed: boolean;
  notes?: string;
  updatedAt: string;
}

// 22. focusSessions
export interface FocusSession {
  id: string;
  sessionKey: string;
  mode: FocusMode;
  plannedMinutes: number;
  actualMinutes: number;
  taskId?: string;
  taskTitle?: string;
  startedAt: string;
  completedAt: string;
  businessDate: string; // YYYY-MM-DD
  completed: boolean;
  notes?: string;
}

// 23. activeTimers
export interface ActiveTimerState {
  id: string; // singleton 'primary'
  sessionKey: string;
  ownerTabId: string;
  mode: FocusMode;
  status: 'idle' | 'running' | 'paused';
  durationMs: number;
  elapsedMs: number;
  startedAtMs?: number;
  taskId?: string;
  completedSessionsCount: number;
  updatedAt: string;
}

// 24. notifications
export interface AppNotification {
  id: string;
  dedupeKey: string;
  category: NotificationCategory;
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  route?: string;
  entityId?: string;
  read: boolean;
  dismissed: boolean;
  createdAt: string;
}

// 25. activityLogs
export interface ActivityLog {
  id: string;
  module: string;
  action: string;
  summary: string;
  entityId?: string;
  createdAt: string;
}

export interface BackupPayload {
  application: 'DailyOS';
  version: string;
  schemaVersion: number;
  workspace: WorkspaceType;
  exportedAt: string;
  recordCounts: Record<string, number>;
  data: {
    profiles: UserProfile[];
    settings: AppSettings[];
    accounts: FinancialAccount[];
    categories: FinancialCategory[];
    transactions: Transaction[];
    recurringTransactions: RecurringTransaction[];
    recurringOccurrences: RecurringOccurrence[];
    budgets: Budget[];
    savingsGoals: SavingsGoal[];
    savingsContributions: SavingsContribution[];
    tasks: Task[];
    subtasks: Subtask[];
    recurringTasks: RecurringTask[];
    notes: Note[];
    projects: Project[];
    milestones: ProjectMilestone[];
    jobApplications: JobApplication[];
    applicationHistory: ApplicationHistory[];
    events: CalendarEvent[];
    habits: Habit[];
    habitLogs: HabitLog[];
    focusSessions: FocusSession[];
    activeTimers: ActiveTimerState[];
    notifications: AppNotification[];
    activityLogs: ActivityLog[];
  };
}
