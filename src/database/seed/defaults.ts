import type { DailyOSDatabase } from '../database';
import type {
  AppSettings,
  Budget,
  FinancialAccount,
  FinancialCategory,
  TaskPriority,
  ThemeMode,
  UserProfile,
} from '../../types/database';
import { getInitials } from '../../utilities/identifiers';

export const DEFAULT_EXPENSE_CATEGORIES: Array<{
  id: string;
  name: string;
  color: string;
  icon: string;
}> = [
  { id: 'cat_exp_food', name: 'Food and Dining', color: '#F59E0B', icon: 'Utensils' },
  { id: 'cat_exp_groceries', name: 'Groceries', color: '#10B981', icon: 'ShoppingCart' },
  { id: 'cat_exp_transport', name: 'Transportation', color: '#2563EB', icon: 'Car' },
  { id: 'cat_exp_fuel', name: 'Fuel', color: '#EA580C', icon: 'Fuel' },
  { id: 'cat_exp_electricity', name: 'Electricity', color: '#EAB308', icon: 'Zap' },
  { id: 'cat_exp_water', name: 'Water', color: '#06B6D4', icon: 'Droplets' },
  { id: 'cat_exp_internet', name: 'Internet', color: '#4F46E5', icon: 'Wifi' },
  { id: 'cat_exp_mobile', name: 'Mobile Load', color: '#8B5CF6', icon: 'Smartphone' },
  { id: 'cat_exp_housing', name: 'Housing', color: '#0F172A', icon: 'Home' },
  { id: 'cat_exp_healthcare', name: 'Healthcare', color: '#EF4444', icon: 'HeartPulse' },
  { id: 'cat_exp_education', name: 'Education', color: '#3B82F6', icon: 'GraduationCap' },
  { id: 'cat_exp_entertainment', name: 'Entertainment', color: '#EC4899', icon: 'Film' },
  { id: 'cat_exp_shopping', name: 'Shopping', color: '#D946EF', icon: 'ShoppingBag' },
  { id: 'cat_exp_software', name: 'Software Subscriptions', color: '#6366F1', icon: 'Laptop' },
  { id: 'cat_exp_business', name: 'Business Expenses', color: '#0284C7', icon: 'Briefcase' },
  { id: 'cat_exp_family', name: 'Family Support', color: '#14B8A6', icon: 'Users' },
  { id: 'cat_exp_debt', name: 'Debt Payments', color: '#DC2626', icon: 'CreditCard' },
  { id: 'cat_exp_travel', name: 'Travel', color: '#0891B2', icon: 'Plane' },
  { id: 'cat_exp_personal', name: 'Personal Care', color: '#F43F5E', icon: 'Sparkles' },
  { id: 'cat_exp_other', name: 'Other Expenses', color: '#64748B', icon: 'Tag' },
];

export const DEFAULT_INCOME_CATEGORIES: Array<{
  id: string;
  name: string;
  color: string;
  icon: string;
}> = [
  { id: 'cat_inc_salary', name: 'Salary', color: '#10B981', icon: 'Wallet' },
  { id: 'cat_inc_freelance', name: 'Freelancing', color: '#2563EB', icon: 'Code' },
  { id: 'cat_inc_consulting', name: 'Consulting', color: '#4F46E5', icon: 'Briefcase' },
  { id: 'cat_inc_business', name: 'Business Income', color: '#059669', icon: 'Building2' },
  { id: 'cat_inc_commission', name: 'Commission', color: '#06B6D4', icon: 'TrendingUp' },
  { id: 'cat_inc_allowance', name: 'Allowance', color: '#8B5CF6', icon: 'Gift' },
  { id: 'cat_inc_investment', name: 'Investment Income', color: '#16A34A', icon: 'Landmark' },
  { id: 'cat_inc_other', name: 'Other Income', color: '#64748B', icon: 'PlusCircle' },
];

export const DEFAULT_NOTE_CATEGORIES = [
  'Personal',
  'Work',
  'Software Development',
  'Important Commands',
  'Client Meetings',
  'Business Ideas',
  'Learning',
  'General',
];

export const DEFAULT_HABIT_SUGGESTIONS = [
  { name: 'Exercise', icon: 'Dumbbell', color: '#10B981', dailyTarget: 30, unit: 'mins', description: 'Daily physical movement or cardio' },
  { name: 'Drink Water', icon: 'Droplets', color: '#06B6D4', dailyTarget: 8, unit: 'glasses', description: 'Stay hydrated throughout the day' },
  { name: 'Read', icon: 'BookOpen', color: '#8B5CF6', dailyTarget: 20, unit: 'pages', description: 'Read non-fiction or technical books' },
  { name: 'Study', icon: 'GraduationCap', color: '#2563EB', dailyTarget: 1, unit: 'session', description: 'Dedicated skill development session' },
  { name: 'Practice Coding', icon: 'Code2', color: '#4F46E5', dailyTarget: 1, unit: 'hour', description: 'Write production code or solve algorithms' },
  { name: 'Apply for Jobs', icon: 'Briefcase', color: '#F59E0B', dailyTarget: 2, unit: 'applications', description: 'Submit tailored job applications' },
  { name: 'Track Expenses', icon: 'Receipt', color: '#059669', dailyTarget: 1, unit: 'log', description: 'Log all daily receipts and transfers' },
  { name: 'Sleep on Time', icon: 'Moon', color: '#334155', dailyTarget: 1, unit: 'night', description: 'In bed before 11:00 PM' },
];

export function buildDefaultCategories(nowIso: string): FinancialCategory[] {
  return [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      ...c,
      kind: 'expense' as const,
      isDefault: true,
      archived: false,
      createdAt: nowIso,
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({
      ...c,
      kind: 'income' as const,
      isDefault: true,
      archived: false,
      createdAt: nowIso,
    })),
  ];
}

export function buildDefaultAccounts(
  currency: string,
  nowIso: string,
  openingBalances?: {
    cash?: number;
    bank?: number;
    gcash?: number;
    maya?: number;
    savings?: number;
  }
): FinancialAccount[] {
  return [
    {
      id: 'acc_cash',
      name: 'Cash',
      type: 'cash',
      openingBalanceMinor: openingBalances?.cash ?? 0,
      currency,
      color: '#10B981',
      icon: 'Banknote',
      description: 'Physical cash on hand',
      includeInAvailableBalance: true,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'acc_bank',
      name: 'Bank Account',
      type: 'bank',
      openingBalanceMinor: openingBalances?.bank ?? 0,
      currency,
      color: '#2563EB',
      icon: 'Landmark',
      description: 'Primary payroll and checking account',
      includeInAvailableBalance: true,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'acc_gcash',
      name: 'GCash',
      type: 'digital_wallet',
      openingBalanceMinor: openingBalances?.gcash ?? 0,
      currency,
      color: '#0284C7',
      icon: 'Smartphone',
      description: 'GCash mobile wallet',
      includeInAvailableBalance: true,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'acc_maya',
      name: 'Maya',
      type: 'digital_wallet',
      openingBalanceMinor: openingBalances?.maya ?? 0,
      currency,
      color: '#059669',
      icon: 'Wallet',
      description: 'Maya digital wallet & bills payment',
      includeInAvailableBalance: true,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'acc_savings',
      name: 'Savings',
      type: 'savings',
      openingBalanceMinor: openingBalances?.savings ?? 0,
      currency,
      color: '#4F46E5',
      icon: 'PiggyBank',
      description: 'Dedicated high-yield reserve & emergency savings',
      includeInAvailableBalance: true,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function buildDefaultSettings(overrides?: Partial<AppSettings>): AppSettings {
  const nowIso = new Date().toISOString();
  return {
    id: 'primary',
    currency: 'PHP',
    locale: 'en-PH',
    timezone: 'Asia/Manila',
    timeFormat: '12h',
    weekStartDay: 1,
    financialMonthStartDay: 1,
    theme: 'light',
    accentColor: 'blue',
    compactMode: false,
    sidebarCollapsed: false,
    privacyMode: false,
    defaultAccountId: 'acc_cash',
    defaultExpenseCategoryId: 'cat_exp_food',
    monthlyIncomeTargetMinor: 5000000, // PHP 50,000
    dailyBudgetMinor: 100000, // PHP 1,000
    monthlyBudgetMinor: 2500000, // PHP 25,000
    defaultTaskPriority: 'medium',
    defaultTaskView: 'list',
    workStartTime: '09:00',
    workEndTime: '18:00',
    focusDurationMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    focusSoundEnabled: true,
    browserNotificationsEnabled: false,
    notificationPrefs: {
      tasks: true,
      bills: true,
      budgets: true,
      interviews: true,
      habits: true,
      focus: true,
    },
    dashboardWidgets: {
      financialSummary: true,
      productivitySummary: true,
      incomeVsExpense: true,
      categoryDonut: true,
      dailyTrend: true,
      netSavingsTrend: true,
      taskCompletion: true,
      projectProgress: true,
      habitHeatmap: true,
      recentTransactions: true,
      upcomingBills: true,
      todayTasks: true,
      recentNotes: true,
      upcomingInterviews: true,
      activeProjects: true,
      financialAlerts: true,
    },
    updatedAt: nowIso,
    ...overrides,
  };
}

export interface OnboardingPayload {
  displayName: string;
  initials?: string;
  language: string;
  currency: string;
  locale: string;
  timezone: string;
  openingBalances: {
    cash: number;
    bank: number;
    gcash: number;
    maya: number;
    savings: number;
  };
  monthlyIncomeTargetMinor: number;
  dailyBudgetMinor: number;
  monthlyBudgetMinor: number;
  defaultTaskPriority: TaskPriority;
  workStartTime: string;
  workEndTime: string;
  focusDurationMinutes: number;
  weekStartDay: 0 | 1;
  theme: ThemeMode;
}

/**
 * Atomically initializes a fresh personal workspace from onboarding.
 * Idempotent: will not duplicate records if called twice or on reload.
 */
export async function initializePersonalWorkspace(
  db: DailyOSDatabase,
  payload: OnboardingPayload
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction(
    'rw',
    [db.profiles, db.settings, db.accounts, db.categories, db.budgets, db.activityLogs],
    async () => {
      const existingProfile = await db.profiles.get('primary');
      if (existingProfile?.onboardingCompleted) {
        return;
      }

      const profile: UserProfile = {
        id: 'primary',
        displayName: payload.displayName.trim() || 'User',
        initials: (payload.initials?.trim() || getInitials(payload.displayName || 'User')).toUpperCase().slice(0, 3),
        language: payload.language || 'en',
        onboardingCompleted: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const settings = buildDefaultSettings({
        currency: payload.currency || 'PHP',
        locale: payload.locale || 'en-PH',
        timezone: payload.timezone || 'Asia/Manila',
        monthlyIncomeTargetMinor: payload.monthlyIncomeTargetMinor,
        dailyBudgetMinor: payload.dailyBudgetMinor,
        monthlyBudgetMinor: payload.monthlyBudgetMinor,
        defaultTaskPriority: payload.defaultTaskPriority,
        workStartTime: payload.workStartTime,
        workEndTime: payload.workEndTime,
        focusDurationMinutes: payload.focusDurationMinutes,
        weekStartDay: payload.weekStartDay,
        theme: payload.theme,
      });

      const categories = buildDefaultCategories(nowIso);
      const accounts = buildDefaultAccounts(settings.currency, nowIso, payload.openingBalances);

      const initialBudgets: Budget[] = [];
      if (payload.dailyBudgetMinor > 0) {
        initialBudgets.push({
          id: 'bud_daily_overall',
          name: 'Daily Expense Budget',
          amountMinor: payload.dailyBudgetMinor,
          period: 'daily',
          warningThreshold: 70,
          criticalThreshold: 90,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      if (payload.monthlyBudgetMinor > 0) {
        initialBudgets.push({
          id: 'bud_monthly_overall',
          name: 'Monthly Expense Budget',
          amountMinor: payload.monthlyBudgetMinor,
          period: 'monthly',
          warningThreshold: 70,
          criticalThreshold: 90,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      await db.profiles.put(profile);
      await db.settings.put(settings);
      await db.categories.bulkPut(categories);
      await db.accounts.bulkPut(accounts);
      if (initialBudgets.length > 0) {
        await db.budgets.bulkPut(initialBudgets);
      }
      await db.activityLogs.put({
        id: 'act_init',
        module: 'system',
        action: 'initialize',
        summary: 'Initialized DailyOS personal workspace',
        createdAt: nowIso,
      });
    }
  );
}
