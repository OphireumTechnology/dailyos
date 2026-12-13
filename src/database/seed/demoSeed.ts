import { clearAllTables, type DailyOSDatabase } from '../database';
import type {
  ApplicationHistory,
  Budget,
  CalendarEvent,
  FocusSession,
  Habit,
  HabitLog,
  JobApplication,
  Note,
  Project,
  ProjectMilestone,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  Subtask,
  Task,
  Transaction,
  UserProfile,
} from '../../types/database';
import { addDaysToBusinessDate, getTodayBusinessDate } from '../../utilities/dates';
import { buildDefaultAccounts, buildDefaultCategories, buildDefaultSettings } from './defaults';

/**
 * Populates the isolated dailyos_demo workspace with realistic 90-day synthetic records:
 * - 5 financial accounts
 * - 150+ financial transactions spanning 90 days
 * - 10 recurring bills
 * - 6 active budgets
 * - 4 savings goals with contributions
 * - 30 personal tasks with subtasks
 * - 15 notes
 * - 6 required projects with milestones
 * - 15 job applications with status history
 * - 8 habits with 45 days of logs
 * - 30 focus sessions
 * - 12 upcoming calendar events
 */
export async function seedDemoWorkspace(db: DailyOSDatabase, force = false): Promise<void> {
  if (!force) {
    const existing = await db.profiles.get('primary');
    if (existing?.onboardingCompleted) return;
  }

  await clearAllTables(db);

  const now = new Date();
  const nowIso = now.toISOString();
  const today = getTodayBusinessDate('Asia/Manila', now);

  const profile: UserProfile = {
    id: 'primary',
    displayName: 'Alex Reyes',
    initials: 'AR',
    language: 'en',
    onboardingCompleted: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const settings = buildDefaultSettings({
    currency: 'PHP',
    locale: 'en-PH',
    timezone: 'Asia/Manila',
    dailyBudgetMinor: 120000, // PHP 1,200
    monthlyBudgetMinor: 3500000, // PHP 35,000
    monthlyIncomeTargetMinor: 8500000, // PHP 85,000
  });

  const categories = buildDefaultCategories(nowIso);
  const accounts = buildDefaultAccounts('PHP', nowIso, {
    cash: 850000, // PHP 8,500
    bank: 6450000, // PHP 64,500
    gcash: 1420000, // PHP 14,200
    maya: 980000, // PHP 9,800
    savings: 14500000, // PHP 145,000
  });

  // 6 Required Projects
  const projects: Project[] = [
    {
      id: 'proj_1',
      name: 'AI Customer Support Platform',
      description: 'Multi-channel support triage portal with SLA tracking and automated ticket routing.',
      clientName: 'Meridian Retail Group',
      category: 'Software Engineering',
      startDate: addDaysToBusinessDate(today, -45),
      deadline: addDaysToBusinessDate(today, 21),
      status: 'development',
      priority: 'high',
      estimatedBudgetMinor: 1800000,
      contractValueMinor: 12000000,
      repositoryUrl: 'https://github.com/ophireumtechnology/support-platform',
      websiteUrl: 'https://example.com/support-platform',
      notes: 'Focus on offline queue resilience and response time metrics.',
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'proj_2',
      name: 'Invoice Intelligence System',
      description: 'Automated invoice categorization, VAT extraction, and reconciliation workflow.',
      clientName: 'Bayanihan Logistics Corp',
      category: 'FinTech',
      startDate: addDaysToBusinessDate(today, -30),
      deadline: addDaysToBusinessDate(today, 14),
      status: 'testing',
      priority: 'urgent',
      estimatedBudgetMinor: 1200000,
      contractValueMinor: 9500000,
      repositoryUrl: 'https://github.com/ophireumtechnology/invoice-intel',
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'proj_3',
      name: 'Personal Portfolio',
      description: 'Minimalist engineering portfolio showcasing architecture case studies and open-source tools.',
      clientName: 'Personal',
      category: 'Personal Brand',
      startDate: addDaysToBusinessDate(today, -60),
      deadline: addDaysToBusinessDate(today, 10),
      status: 'development',
      priority: 'medium',
      estimatedBudgetMinor: 350000,
      contractValueMinor: 0,
      repositoryUrl: 'https://github.com/ophireumtechnology/portfolio',
      websiteUrl: 'https://ophireumtechnology.github.io',
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'proj_4',
      name: 'Weather Routing Dashboard',
      description: 'Maritime and logistics route advisories with regional weather alert overlays.',
      clientName: 'Pacific Freight Solutions',
      category: 'Analytics',
      startDate: addDaysToBusinessDate(today, -20),
      deadline: addDaysToBusinessDate(today, 35),
      status: 'planning',
      priority: 'medium',
      estimatedBudgetMinor: 1500000,
      contractValueMinor: 11000000,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'proj_5',
      name: 'Client Management Portal',
      description: 'Self-service client onboarding, milestone approvals, and billing ledger.',
      clientName: 'Northstar Advisory',
      category: 'SaaS',
      startDate: addDaysToBusinessDate(today, -75),
      deadline: addDaysToBusinessDate(today, -5),
      status: 'completed',
      priority: 'high',
      estimatedBudgetMinor: 900000,
      contractValueMinor: 8500000,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'proj_6',
      name: 'DailyOS Development',
      description: 'Offline-first personal productivity and financial intelligence PWA by Y & B Technology.',
      clientName: 'Y & B Technology',
      category: 'Product Engineering',
      startDate: addDaysToBusinessDate(today, -50),
      deadline: addDaysToBusinessDate(today, 30),
      status: 'development',
      priority: 'urgent',
      estimatedBudgetMinor: 600000,
      contractValueMinor: 0,
      repositoryUrl: 'https://github.com/OphireumTechnology/dailyos',
      websiteUrl: 'https://ophireumtechnology.github.io/dailyos/',
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const milestones: ProjectMilestone[] = [
    { id: 'ms_1', projectId: 'proj_1', title: 'Core ticketing API & IndexedDB cache', dueDate: addDaysToBusinessDate(today, -10), completed: true, completedAt: nowIso, createdAt: nowIso },
    { id: 'ms_2', projectId: 'proj_1', title: 'SLA escalation notifications', dueDate: addDaysToBusinessDate(today, 7), completed: false, createdAt: nowIso },
    { id: 'ms_3', projectId: 'proj_2', title: 'VAT validation engine', dueDate: addDaysToBusinessDate(today, -4), completed: true, completedAt: nowIso, createdAt: nowIso },
    { id: 'ms_4', projectId: 'proj_2', title: 'UAT sign-off with accounting team', dueDate: addDaysToBusinessDate(today, 9), completed: false, createdAt: nowIso },
    { id: 'ms_5', projectId: 'proj_6', title: 'PocketFlow centavo precision ledger', dueDate: addDaysToBusinessDate(today, -2), completed: true, completedAt: nowIso, createdAt: nowIso },
    { id: 'ms_6', projectId: 'proj_6', title: 'PWA offline audit & release build', dueDate: addDaysToBusinessDate(today, 12), completed: false, createdAt: nowIso },
  ];

  // Generate 158 realistic financial transactions over 90 days
  const transactions: Transaction[] = [];
  let txCounter = 1;
  const pushTx = (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'currency'>) => {
    transactions.push({
      ...tx,
      id: `tx_demo_${String(txCounter++).padStart(3, '0')}`,
      currency: 'PHP',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  };

  // Bi-monthly salary & freelance income across 3 months (90 days)
  for (let m = 0; m < 3; m++) {
    const offset1 = -(m * 30 + 15);
    const offset2 = -(m * 30 + 1);
    pushTx({
      type: 'income',
      status: 'posted',
      amountMinor: 3850000, // PHP 38,500
      accountId: 'acc_bank',
      categoryId: 'cat_inc_salary',
      merchant: 'Y & B Technology Payroll',
      description: 'Mid-month Salary Credit',
      paymentMethod: 'Bank Transfer',
      transactionDate: addDaysToBusinessDate(today, offset1),
      transactionTime: '09:00',
      tags: ['payroll', 'salary'],
    });
    pushTx({
      type: 'income',
      status: 'posted',
      amountMinor: 3850000,
      accountId: 'acc_bank',
      categoryId: 'cat_inc_salary',
      merchant: 'Y & B Technology Payroll',
      description: 'End-of-month Salary Credit',
      paymentMethod: 'Bank Transfer',
      transactionDate: addDaysToBusinessDate(today, offset2),
      transactionTime: '09:00',
      tags: ['payroll', 'salary'],
    });
    pushTx({
      type: 'income',
      status: 'posted',
      amountMinor: 1650000 + m * 200000,
      accountId: 'acc_gcash',
      categoryId: 'cat_inc_freelance',
      projectId: m === 0 ? 'proj_1' : m === 1 ? 'proj_2' : 'proj_5',
      merchant: m === 0 ? 'Meridian Retail Group' : 'Bayanihan Logistics',
      description: 'Freelance milestone consulting fee',
      paymentMethod: 'GCash',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 8)),
      transactionTime: '14:30',
      tags: ['freelance', 'client'],
    });
    // Monthly savings transfer
    pushTx({
      type: 'transfer',
      status: 'posted',
      amountMinor: 1500000, // PHP 15,000
      accountId: 'acc_bank',
      destinationAccountId: 'acc_savings',
      description: 'Monthly emergency fund & goal allocation transfer',
      paymentMethod: 'Internal Transfer',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 2)),
      transactionTime: '10:00',
      tags: ['savings', 'transfer'],
    });
    // Wallet top-up transfer
    pushTx({
      type: 'transfer',
      status: 'posted',
      amountMinor: 800000,
      accountId: 'acc_bank',
      destinationAccountId: 'acc_gcash',
      description: 'GCash monthly bills & wallet top-up',
      paymentMethod: 'InstaPay',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 14)),
      transactionTime: '11:15',
      tags: ['topup'],
    });
    // Recurring monthly utilities & rent
    pushTx({
      type: 'expense',
      status: 'posted',
      amountMinor: 1450000, // PHP 14,500
      accountId: 'acc_bank',
      categoryId: 'cat_exp_housing',
      merchant: 'Avida Property Management',
      description: 'Monthly Condo Rent',
      paymentMethod: 'Bank Transfer',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 5)),
      transactionTime: '08:30',
      tags: ['rent', 'housing'],
    });
    pushTx({
      type: 'expense',
      status: 'posted',
      amountMinor: 345000 + m * 22000,
      accountId: 'acc_gcash',
      categoryId: 'cat_exp_electricity',
      merchant: 'Meralco',
      description: 'Monthly Electricity Bill',
      paymentMethod: 'GCash Bills',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 11)),
      transactionTime: '16:20',
      tags: ['utilities', 'meralco'],
    });
    pushTx({
      type: 'expense',
      status: 'posted',
      amountMinor: 189900,
      accountId: 'acc_maya',
      categoryId: 'cat_exp_internet',
      merchant: 'PLDT Home Fibr',
      description: 'Fiber Broadband Subscription',
      paymentMethod: 'Maya',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 12)),
      transactionTime: '12:00',
      tags: ['utilities', 'internet'],
    });
    pushTx({
      type: 'expense',
      status: 'posted',
      amountMinor: 58000 + m * 4500,
      accountId: 'acc_gcash',
      categoryId: 'cat_exp_water',
      merchant: 'Maynilad Water',
      description: 'Monthly Water Utility Bill',
      paymentMethod: 'GCash',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 13)),
      transactionTime: '13:10',
      tags: ['utilities', 'water'],
    });
    pushTx({
      type: 'expense',
      status: 'posted',
      amountMinor: 129900,
      accountId: 'acc_maya',
      categoryId: 'cat_exp_software',
      projectId: 'proj_6',
      merchant: 'GitHub & Cloud Tools',
      description: 'Developer Productivity Suite Subscription',
      paymentMethod: 'Maya Virtual Card',
      transactionDate: addDaysToBusinessDate(today, -(m * 30 + 9)),
      transactionTime: '09:45',
      tags: ['software', 'dev'],
    });
  }

  // Daily realistic expenses over 90 days (130+ entries)
  const dailyTemplates = [
    { cat: 'cat_exp_food', merchant: 'Jollibee', desc: 'Lunch meal combo', min: 18500, max: 32000, acc: 'acc_cash' },
    { cat: 'cat_exp_food', merchant: 'Pickup Coffee / Bo\'s', desc: 'Afternoon iced americano', min: 11500, max: 19500, acc: 'acc_gcash' },
    { cat: 'cat_exp_transport', merchant: 'GrabCar / MRT', desc: 'Commute fare to Makati CBD', min: 12000, max: 34000, acc: 'acc_gcash' },
    { cat: 'cat_exp_groceries', merchant: 'SM Supermarket', desc: 'Weekly groceries & fresh produce', min: 145000, max: 265000, acc: 'acc_maya' },
    { cat: 'cat_exp_food', merchant: 'Local Carinderia & Bakery', desc: 'Breakfast & pandesal', min: 8500, max: 16000, acc: 'acc_cash' },
    { cat: 'cat_exp_personal', merchant: 'Watsons', desc: 'Personal care & toiletries', min: 32000, max: 65000, acc: 'acc_maya' },
    { cat: 'cat_exp_mobile', merchant: 'Globe / Smart', desc: 'Prepaid data promo load', min: 19900, max: 39900, acc: 'acc_gcash' },
    { cat: 'cat_exp_healthcare', merchant: 'Mercury Drug', desc: 'Vitamins & pharmacy supplies', min: 45000, max: 85000, acc: 'acc_cash' },
    { cat: 'cat_exp_business', merchant: 'Domain & Hosting', desc: 'Client staging server infrastructure', min: 55000, max: 95000, acc: 'acc_bank', proj: 'proj_1' },
    { cat: 'cat_exp_entertainment', merchant: 'Spotify & Cinema', desc: 'Weekend movie & streaming', min: 24900, max: 52000, acc: 'acc_maya' },
    { cat: 'cat_exp_family', merchant: 'Family Support', desc: 'Parents household allowance', min: 250000, max: 350000, acc: 'acc_bank' },
  ];

  for (let dayOffset = 89; dayOffset >= 0; dayOffset--) {
    const dateStr = addDaysToBusinessDate(today, -dayOffset);
    // 1 to 2 daily items deterministically seeded
    const t1 = dailyTemplates[(dayOffset * 3) % dailyTemplates.length];
    const amt1 = t1.min + ((dayOffset * 137) % Math.max(100, t1.max - t1.min));
    const roundedAmt1 = Math.round(amt1 / 500) * 500;
    pushTx({
      type: 'expense',
      status: 'posted',
      amountMinor: roundedAmt1,
      accountId: t1.acc,
      categoryId: t1.cat,
      projectId: t1.proj,
      merchant: t1.merchant,
      description: t1.desc,
      paymentMethod: t1.acc === 'acc_cash' ? 'Cash' : t1.acc === 'acc_gcash' ? 'GCash' : 'Card',
      transactionDate: dateStr,
      transactionTime: '12:30',
      tags: ['daily'],
    });

    if (dayOffset % 2 === 0) {
      const t2 = dailyTemplates[(dayOffset * 5 + 2) % 4];
      const amt2 = t2.min + ((dayOffset * 89) % Math.max(100, t2.max - t2.min));
      const roundedAmt2 = Math.round(amt2 / 500) * 500;
      pushTx({
        type: 'expense',
        status: 'posted',
        amountMinor: roundedAmt2,
        accountId: t2.acc,
        categoryId: t2.cat,
        merchant: t2.merchant,
        description: t2.desc,
        paymentMethod: t2.acc === 'acc_cash' ? 'Cash' : 'Digital Wallet',
        transactionDate: dateStr,
        transactionTime: '18:15',
        tags: ['daily'],
      });
    }
  }

  // Add 1 pending transaction to verify pending exclusion
  pushTx({
    type: 'expense',
    status: 'pending',
    amountMinor: 245000,
    accountId: 'acc_bank',
    categoryId: 'cat_exp_shopping',
    merchant: 'Mechanical Keyboard Order',
    description: 'Pending online hardware order',
    paymentMethod: 'Bank Debit',
    transactionDate: today,
    transactionTime: '10:00',
    tags: ['pending', 'hardware'],
  });

  // 10 Recurring Bills & Schedules
  const recurringTransactions: RecurringTransaction[] = [
    { id: 'rec_1', name: 'Meralco Electricity Bill', amountMinor: 350000, currency: 'PHP', type: 'expense', accountId: 'acc_gcash', categoryId: 'cat_exp_electricity', startDate: addDaysToBusinessDate(today, -60), nextDueDate: addDaysToBusinessDate(today, 3), frequency: 'monthly', reminderDays: 3, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_2', name: 'PLDT Fiber Internet', amountMinor: 189900, currency: 'PHP', type: 'expense', accountId: 'acc_maya', categoryId: 'cat_exp_internet', startDate: addDaysToBusinessDate(today, -60), nextDueDate: addDaysToBusinessDate(today, 5), frequency: 'monthly', reminderDays: 3, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_3', name: 'Condo Monthly Rent', amountMinor: 1450000, currency: 'PHP', type: 'expense', accountId: 'acc_bank', categoryId: 'cat_exp_housing', startDate: addDaysToBusinessDate(today, -90), nextDueDate: addDaysToBusinessDate(today, 8), frequency: 'monthly', reminderDays: 5, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_4', name: 'Maynilad Water Utility', amountMinor: 62000, currency: 'PHP', type: 'expense', accountId: 'acc_gcash', categoryId: 'cat_exp_water', startDate: addDaysToBusinessDate(today, -60), nextDueDate: addDaysToBusinessDate(today, -1), frequency: 'monthly', reminderDays: 2, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_5', name: 'Globe Postpaid Mobile', amountMinor: 99900, currency: 'PHP', type: 'expense', accountId: 'acc_maya', categoryId: 'cat_exp_mobile', startDate: addDaysToBusinessDate(today, -60), nextDueDate: addDaysToBusinessDate(today, 11), frequency: 'monthly', reminderDays: 2, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_6', name: 'Developer Cloud & Tools', amountMinor: 129900, currency: 'PHP', type: 'expense', accountId: 'acc_maya', categoryId: 'cat_exp_software', startDate: addDaysToBusinessDate(today, -60), nextDueDate: addDaysToBusinessDate(today, 14), frequency: 'monthly', reminderDays: 3, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_7', name: 'Spotify Premium Duo', amountMinor: 19900, currency: 'PHP', type: 'expense', accountId: 'acc_gcash', categoryId: 'cat_exp_entertainment', startDate: addDaysToBusinessDate(today, -90), nextDueDate: addDaysToBusinessDate(today, 6), frequency: 'monthly', reminderDays: 1, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_8', name: 'Gym Membership', amountMinor: 185000, currency: 'PHP', type: 'expense', accountId: 'acc_bank', categoryId: 'cat_exp_personal', startDate: addDaysToBusinessDate(today, -60), nextDueDate: addDaysToBusinessDate(today, 18), frequency: 'monthly', reminderDays: 3, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_9', name: 'Mid-Month Salary Credit', amountMinor: 3850000, currency: 'PHP', type: 'income', accountId: 'acc_bank', categoryId: 'cat_inc_salary', startDate: addDaysToBusinessDate(today, -90), nextDueDate: addDaysToBusinessDate(today, 4), frequency: 'biweekly', reminderDays: 1, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'rec_10', name: 'Annual Domain Renewal', amountMinor: 140000, currency: 'PHP', type: 'expense', accountId: 'acc_maya', categoryId: 'cat_exp_business', startDate: addDaysToBusinessDate(today, -120), nextDueDate: addDaysToBusinessDate(today, 42), frequency: 'annually', reminderDays: 7, autoPost: false, status: 'active', createdAt: nowIso, updatedAt: nowIso },
  ];

  // 6 Active Budgets
  const budgets: Budget[] = [
    { id: 'bud_1', name: 'Daily Expense Cap', amountMinor: 120000, period: 'daily', warningThreshold: 70, criticalThreshold: 90, active: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'bud_2', name: 'Weekly Living Budget', amountMinor: 850000, period: 'weekly', warningThreshold: 70, criticalThreshold: 90, active: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'bud_3', name: 'Monthly Total Expenses', amountMinor: 3500000, period: 'monthly', warningThreshold: 70, criticalThreshold: 90, active: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'bud_4', name: 'Food & Dining Monthly', amountMinor: 800000, period: 'monthly', categoryId: 'cat_exp_food', warningThreshold: 70, criticalThreshold: 90, active: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'bud_5', name: 'Transportation Monthly', amountMinor: 400000, period: 'monthly', categoryId: 'cat_exp_transport', warningThreshold: 70, criticalThreshold: 90, active: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'bud_6', name: 'Groceries Monthly', amountMinor: 750000, period: 'monthly', categoryId: 'cat_exp_groceries', warningThreshold: 70, criticalThreshold: 90, active: true, createdAt: nowIso, updatedAt: nowIso },
  ];

  // 4 Savings Goals + Contributions
  const savingsGoals: SavingsGoal[] = [
    { id: 'goal_1', name: 'Emergency Fund (6 Months)', targetAmountMinor: 18000000, targetDate: addDaysToBusinessDate(today, 180), linkedAccountId: 'acc_savings', icon: 'Shield', color: '#10B981', description: 'Six months of essential living expenses', status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'goal_2', name: 'New MacBook Pro Workstation', targetAmountMinor: 11500000, targetDate: addDaysToBusinessDate(today, 120), linkedAccountId: 'acc_savings', icon: 'Laptop', color: '#2563EB', description: 'Upgrade primary engineering machine', status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'goal_3', name: 'Business Capital Reserve', targetAmountMinor: 10000000, targetDate: addDaysToBusinessDate(today, 240), linkedAccountId: 'acc_savings', icon: 'Briefcase', color: '#4F46E5', description: 'Seed capital for Y & B Technology tools', status: 'active', createdAt: nowIso, updatedAt: nowIso },
    { id: 'goal_4', name: 'Palawan & Siargao Trip', targetAmountMinor: 4500000, targetDate: addDaysToBusinessDate(today, 95), linkedAccountId: 'acc_savings', icon: 'Plane', color: '#06B6D4', description: 'Annual vacation fund', status: 'active', createdAt: nowIso, updatedAt: nowIso },
  ];

  const savingsContributions: SavingsContribution[] = [
    { id: 'sc_1', goalId: 'goal_1', amountMinor: 9500000, type: 'contribution', mode: 'manual_allocation', contributionDate: addDaysToBusinessDate(today, -60), notes: 'Initial emergency reserve allocation', createdAt: nowIso },
    { id: 'sc_2', goalId: 'goal_1', amountMinor: 1500000, type: 'contribution', mode: 'manual_allocation', contributionDate: addDaysToBusinessDate(today, -30), notes: 'Monthly deposit', createdAt: nowIso },
    { id: 'sc_3', goalId: 'goal_2', amountMinor: 4800000, type: 'contribution', mode: 'manual_allocation', contributionDate: addDaysToBusinessDate(today, -45), notes: 'Freelance milestone savings', createdAt: nowIso },
    { id: 'sc_4', goalId: 'goal_3', amountMinor: 2500000, type: 'contribution', mode: 'manual_allocation', contributionDate: addDaysToBusinessDate(today, -20), notes: 'Consulting allocation', createdAt: nowIso },
    { id: 'sc_5', goalId: 'goal_4', amountMinor: 1700000, type: 'contribution', mode: 'manual_allocation', contributionDate: addDaysToBusinessDate(today, -15), notes: 'Travel fund deposit', createdAt: nowIso },
  ];

  // 30 Personal Tasks across projects & statuses
  const taskSpecs: Array<{
    title: string;
    priority: Task['priority'];
    status: Task['status'];
    dueOffset: number;
    projectId?: string;
    tags: string[];
  }> = [
    { title: 'Finalize PocketFlow centavo ledger unit tests', priority: 'urgent', status: 'in_progress', dueOffset: 0, projectId: 'proj_6', tags: ['finance', 'testing'] },
    { title: 'Review Meralco and Maynilad monthly bills', priority: 'high', status: 'todo', dueOffset: 0, tags: ['finance', 'bills'] },
    { title: 'Prepare architecture slides for Meridian sprint demo', priority: 'high', status: 'todo', dueOffset: 0, projectId: 'proj_1', tags: ['client'] },
    { title: 'Implement VAT extraction edge-case fixtures', priority: 'urgent', status: 'in_progress', dueOffset: 0, projectId: 'proj_2', tags: ['fintech'] },
    { title: 'Send weekly status update to Bayanihan Logistics', priority: 'medium', status: 'completed', dueOffset: -1, projectId: 'proj_2', tags: ['client'] },
    { title: 'Configure PWA offline service worker caching', priority: 'high', status: 'completed', dueOffset: -2, projectId: 'proj_6', tags: ['pwa'] },
    { title: 'Audit Smart Entry Tagalog expense dictionary', priority: 'medium', status: 'completed', dueOffset: -3, projectId: 'proj_6', tags: ['nlp'] },
    { title: 'Deploy portfolio case study for Weather Routing', priority: 'low', status: 'todo', dueOffset: 2, projectId: 'proj_3', tags: ['portfolio'] },
    { title: 'Design maritime alert layer schema', priority: 'medium', status: 'todo', dueOffset: 3, projectId: 'proj_4', tags: ['architecture'] },
    { title: 'Verify backup JSON foreign-key validator', priority: 'high', status: 'todo', dueOffset: 1, projectId: 'proj_6', tags: ['security'] },
    { title: 'Prepare system design questions for technical interview', priority: 'high', status: 'in_progress', dueOffset: 1, tags: ['career'] },
    { title: 'Renew annual SSL & domain certificates', priority: 'medium', status: 'waiting', dueOffset: 4, projectId: 'proj_3', tags: ['devops'] },
    { title: 'Reconcile GCash & Maya receipts for this week', priority: 'medium', status: 'todo', dueOffset: 0, tags: ['finance'] },
    { title: 'Refactor SLA escalation retry queue', priority: 'high', status: 'completed', dueOffset: -4, projectId: 'proj_1', tags: ['backend'] },
    { title: 'Build ExcelJS summary worksheet formatter', priority: 'high', status: 'completed', dueOffset: -1, projectId: 'proj_6', tags: ['reports'] },
    { title: 'Write E2E checklist for backup restoration', priority: 'medium', status: 'todo', dueOffset: 5, projectId: 'proj_6', tags: ['qa'] },
    { title: 'Follow up with Northstar Advisory on final sign-off', priority: 'low', status: 'completed', dueOffset: -6, projectId: 'proj_5', tags: ['client'] },
    { title: 'Archive legacy invoice parser templates', priority: 'low', status: 'completed', dueOffset: -5, projectId: 'proj_5', tags: ['cleanup'] },
    { title: 'Optimize mobile bottom navigation safe areas', priority: 'medium', status: 'todo', dueOffset: 3, projectId: 'proj_6', tags: ['ui', 'mobile'] },
    { title: 'Benchmark IndexedDB query latency with 2,000 rows', priority: 'medium', status: 'todo', dueOffset: 6, projectId: 'proj_6', tags: ['performance'] },
    { title: 'Update resume with Invoice Intelligence outcomes', priority: 'high', status: 'completed', dueOffset: -2, tags: ['career'] },
    { title: 'Draft API contract for maritime weather feeds', priority: 'medium', status: 'in_progress', dueOffset: 4, projectId: 'proj_4', tags: ['api'] },
    { title: 'Set up GitHub Pages base-path deploy workflow', priority: 'high', status: 'completed', dueOffset: -1, projectId: 'proj_6', tags: ['ci'] },
    { title: 'Review overdue Q4 tax filing reminders', priority: 'urgent', status: 'todo', dueOffset: -2, tags: ['finance', 'tax'] },
    { title: 'Book annual dental checkup', priority: 'low', status: 'todo', dueOffset: -1, tags: ['health'] },
    { title: 'Add keyboard movement buttons to Kanban cards', priority: 'medium', status: 'completed', dueOffset: -2, projectId: 'proj_6', tags: ['a11y'] },
    { title: 'Test support ticket classification latency', priority: 'high', status: 'completed', dueOffset: -3, projectId: 'proj_1', tags: ['qa'] },
    { title: 'Review client billing schedule for next quarter', priority: 'medium', status: 'waiting', dueOffset: 7, projectId: 'proj_1', tags: ['finance'] },
    { title: 'Draft onboarding copy for Personal Portfolio', priority: 'low', status: 'completed', dueOffset: -4, projectId: 'proj_3', tags: ['copy'] },
    { title: 'Validate invoice PDF table pagination', priority: 'high', status: 'completed', dueOffset: -2, projectId: 'proj_2', tags: ['pdf'] },
  ];

  const tasks: Task[] = taskSpecs.map((spec, idx) => ({
    id: `task_demo_${idx + 1}`,
    title: spec.title,
    description: `Action item tracked in DailyOS (${spec.tags.join(', ')}).`,
    priority: spec.priority,
    status: spec.status,
    dueDate: addDaysToBusinessDate(today, spec.dueOffset),
    dueTime: spec.dueOffset === 0 ? '17:00' : undefined,
    projectId: spec.projectId,
    tags: spec.tags,
    estimatedMinutes: 45,
    archived: false,
    sortOrder: idx,
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: spec.status === 'completed' ? nowIso : undefined,
  }));

  const subtasks: Subtask[] = [
    { id: 'sub_1', taskId: 'task_demo_1', title: 'Test opening balance and transfers', completed: true, sortOrder: 0, createdAt: nowIso },
    { id: 'sub_2', taskId: 'task_demo_1', title: 'Test pending and cancelled exclusions', completed: true, sortOrder: 1, createdAt: nowIso },
    { id: 'sub_3', taskId: 'task_demo_1', title: 'Verify daily and monthly budget thresholds', completed: false, sortOrder: 2, createdAt: nowIso },
    { id: 'sub_4', taskId: 'task_demo_3', title: 'Export Q4 SLA charts', completed: true, sortOrder: 0, createdAt: nowIso },
    { id: 'sub_5', taskId: 'task_demo_3', title: 'Rehearse 10-minute walkthrough', completed: false, sortOrder: 1, createdAt: nowIso },
  ];

  // 15 Personal Notes
  const noteSeeds: Array<{ title: string; category: string; pinned?: boolean; favorite?: boolean; color: string; tags: string[]; content: string }> = [
    { title: 'DailyOS 2.0 Architecture Checklist', category: 'Software Development', pinned: true, favorite: true, color: '#2563EB', tags: ['dailyos', 'architecture'], content: '# DailyOS 2.0 Core Principles\n\n- **Integer minor units** (centavos) for all financial calculations\n- **Offline-first IndexedDB** via Dexie with separate personal & demo stores\n- **Zero external telemetry** — personal data stays on device\n\n```bash\nnpm run verify\n```' },
    { title: 'Monthly Financial Review Protocol', category: 'Personal', pinned: true, color: '#10B981', tags: ['finance', 'routine'], content: '## Every 1st of the Month\n\n1. Reconcile **Cash**, **Bank**, **GCash**, and **Maya** balances.\n2. Review recurring bills due in the next 14 days.\n3. Transfer target savings allocation to Emergency Fund.\n4. Export encrypted local JSON backup.' },
    { title: 'Useful Git & Vite Commands', category: 'Important Commands', favorite: true, color: '#4F46E5', tags: ['git', 'cli'], content: '```bash\n# Clean production build with subpath\nVITE_BASE_PATH=/dailyos/ npm run build\n\n# Run Vitest suite\nnpm run test\n```' },
    { title: 'Meridian Client Meeting Notes', category: 'Client Meetings', color: '#F59E0B', tags: ['meridian', 'meeting'], content: '### Attendees\n- Product Lead, Ops Director, Alex\n\n### Decisions\n- Prioritize P1 ticket escalation rules\n- Target UAT handoff in 2 weeks' },
    { title: 'Bayanihan Logistics VAT Rules', category: 'Work', color: '#06B6D4', tags: ['fintech', 'vat'], content: '- Standard VAT rate: 12%\n- Support zero-rated and VAT-exempt line items\n- Preserve centavo rounding on summary totals' },
    { title: 'System Design Interview Prep', category: 'Learning', favorite: true, color: '#8B5CF6', tags: ['interview', 'systems'], content: '## Key Topics\n- Idempotency keys for financial ledgers\n- Eventual vs strong consistency\n- Offline-first conflict resolution' },
    { title: 'Y & B Technology Product Roadmap', category: 'Business Ideas', color: '#0F172A', tags: ['strategy', 'ybtech'], content: 'Focus on zero-subscription, high-trust offline personal utilities tailored for Philippine professionals and freelancers.' },
    { title: 'PostgreSQL vs IndexedDB Indexing Notes', category: 'Software Development', color: '#2563EB', tags: ['database'], content: 'Compound unique indexes like `[habitId+businessDate]` prevent race-condition duplicates even across multiple browser tabs.' },
    { title: 'Grocery Staples Checklist', category: 'Personal', color: '#10B981', tags: ['home'], content: '- Rice, eggs, chicken breast\n- Coffee beans, oat milk\n- Fresh vegetables & calamansi' },
    { title: 'Weather Routing API Data Model', category: 'Work', color: '#06B6D4', tags: ['weather', 'schema'], content: 'Track waypoint coordinates, wind gusts, wave height, and advisory severity windows.' },
    { title: 'Accessibility Audit Reminders', category: 'Software Development', color: '#4F46E5', tags: ['a11y'], content: '- Maintain 4.5:1 contrast ratio\n- Keyboard-accessible Kanban controls\n- Respect `prefers-reduced-motion`' },
    { title: 'Quarterly Tax Deduction Notes', category: 'Personal', color: '#F59E0B', tags: ['tax', 'finance'], content: 'Tag business software subscriptions, home office internet, and workstation upgrades under `Business Expenses`.' },
    { title: 'TypeScript Strict Mode Patterns', category: 'Learning', color: '#8B5CF6', tags: ['typescript'], content: 'Prefer discriminated unions for transaction states and exhaustive switch helpers for recurrence intervals.' },
    { title: 'Palawan Trip Itinerary Ideas', category: 'Personal', color: '#06B6D4', tags: ['travel'], content: '- El Nido island hopping Tour A & C\n- Book flights 60 days ahead\n- Budget: PHP 45,000 all-in' },
    { title: 'Weekly Retrospective Template', category: 'General', color: '#64748B', tags: ['reflection'], content: '1. Biggest win this week\n2. Budget variance check\n3. Top 3 priorities for next week' },
  ];

  const notes: Note[] = noteSeeds.map((n, i) => ({
    id: `note_demo_${i + 1}`,
    title: n.title,
    content: n.content,
    category: n.category,
    tags: n.tags,
    color: n.color,
    pinned: !!n.pinned,
    favorite: !!n.favorite,
    archived: false,
    trashed: false,
    createdAt: nowIso,
    updatedAt: new Date(now.getTime() - i * 3600_000 * 6).toISOString(),
  }));

  // 15 Job Applications + History
  const jobSeeds: Array<{
    company: string;
    jobTitle: string;
    source: JobApplication['source'];
    work: JobApplication['workArrangement'];
    salary: number;
    status: JobApplication['status'];
    appliedOffset?: number;
    interviewOffset?: number;
    followUpOffset?: number;
  }> = [
    { company: 'Maya Philippines', jobTitle: 'Senior Frontend Engineer', source: 'LinkedIn', work: 'hybrid', salary: 14500000, status: 'final_interview', appliedOffset: -18, interviewOffset: 2, followUpOffset: 4 },
    { company: 'GCash (Mynt)', jobTitle: 'Staff React Engineer', source: 'LinkedIn', work: 'hybrid', salary: 16000000, status: 'technical_interview', appliedOffset: -14, interviewOffset: 4, followUpOffset: 6 },
    { company: 'Canva Manila', jobTitle: 'Frontend Platform Engineer', source: 'Referral', work: 'hybrid', salary: 17500000, status: 'initial_interview', appliedOffset: -10, interviewOffset: 1, followUpOffset: 3 },
    { company: 'Stripe Remote APAC', jobTitle: 'Full Stack Product Engineer', source: 'Company Website', work: 'remote', salary: 22000000, status: 'assessment', appliedOffset: -12, followUpOffset: 2 },
    { company: 'Atlassian', jobTitle: 'Senior UI Engineer', source: 'LinkedIn', work: 'remote', salary: 19500000, status: 'offer_received', appliedOffset: -28, interviewOffset: -3 },
    { company: 'Xendit Philippines', jobTitle: 'Lead TypeScript Developer', source: 'JobStreet', work: 'hybrid', salary: 15000000, status: 'screening', appliedOffset: -6, followUpOffset: 5 },
    { company: 'Coins.ph', jobTitle: 'Web3 & FinTech Frontend Engineer', source: 'Indeed', work: 'hybrid', salary: 13500000, status: 'applied', appliedOffset: -4 },
    { company: 'Kumu', jobTitle: 'React Performance Engineer', source: 'OnlineJobs.ph', work: 'remote', salary: 12000000, status: 'applied', appliedOffset: -5 },
    { company: 'Sprout Solutions', jobTitle: 'Senior Software Engineer', source: 'JobStreet', work: 'hybrid', salary: 13000000, status: 'rejected', appliedOffset: -32 },
    { company: 'PayMongo', jobTitle: 'Frontend Architect', source: 'Company Website', work: 'remote', salary: 16500000, status: 'technical_interview', appliedOffset: -16, interviewOffset: 5 },
    { company: 'Wise APAC', jobTitle: 'Product Engineer (Web)', source: 'LinkedIn', work: 'remote', salary: 21000000, status: 'screening', appliedOffset: -7 },
    { company: 'Accenture Technology', jobTitle: 'Application Architecture Lead', source: 'JobStreet', work: 'onsite', salary: 12500000, status: 'withdrawn', appliedOffset: -25 },
    { company: 'Linear', jobTitle: 'Design Engineer', source: 'Company Website', work: 'remote', salary: 24000000, status: 'saved' },
    { company: 'Vercel', jobTitle: 'Solutions Architect', source: 'LinkedIn', work: 'remote', salary: 23000000, status: 'saved' },
    { company: 'Shopee Philippines', jobTitle: 'Senior Web Engineer', source: 'Indeed', work: 'onsite', salary: 14000000, status: 'rejected', appliedOffset: -40 },
  ];

  const jobApplications: JobApplication[] = [];
  const applicationHistory: ApplicationHistory[] = [];
  jobSeeds.forEach((j, idx) => {
    const id = `job_demo_${idx + 1}`;
    jobApplications.push({
      id,
      company: j.company,
      jobTitle: j.jobTitle,
      source: j.source,
      employmentType: 'full_time',
      workArrangement: j.work,
      location: j.work === 'remote' ? 'Remote (PH / APAC)' : 'BGC / Makati, Metro Manila',
      currency: 'PHP',
      expectedSalaryMinor: j.salary,
      applicationDate: j.appliedOffset !== undefined ? addDaysToBusinessDate(today, j.appliedOffset) : undefined,
      interviewDate: j.interviewOffset !== undefined ? addDaysToBusinessDate(today, j.interviewOffset) : undefined,
      interviewTime: j.interviewOffset !== undefined ? (idx % 2 === 0 ? '14:00' : '10:30') : undefined,
      followUpDate: j.followUpOffset !== undefined ? addDaysToBusinessDate(today, j.followUpOffset) : undefined,
      recruiterName: idx % 2 === 0 ? 'Camille Santos' : 'Miguel Cruz',
      status: j.status,
      notes: 'Tracked via DailyOS Job Pipeline.',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Build realistic progression history for accurate funnel analytics
    const chain: JobApplication['status'][] = [];
    if (j.status === 'saved') chain.push('saved');
    else if (j.status === 'applied') chain.push('applied');
    else if (j.status === 'screening') chain.push('applied', 'screening');
    else if (j.status === 'assessment') chain.push('applied', 'screening', 'assessment');
    else if (j.status === 'initial_interview') chain.push('applied', 'screening', 'initial_interview');
    else if (j.status === 'technical_interview') chain.push('applied', 'screening', 'initial_interview', 'technical_interview');
    else if (j.status === 'final_interview') chain.push('applied', 'screening', 'initial_interview', 'technical_interview', 'final_interview');
    else if (j.status === 'offer_received') chain.push('applied', 'screening', 'initial_interview', 'technical_interview', 'final_interview', 'offer_received');
    else if (j.status === 'rejected') chain.push('applied', 'screening', 'rejected');
    else if (j.status === 'withdrawn') chain.push('applied', 'withdrawn');

    chain.forEach((st, stepIdx) => {
      applicationHistory.push({
        id: `hist_${idx + 1}_${stepIdx}`,
        applicationId: id,
        fromStatus: stepIdx > 0 ? chain[stepIdx - 1] : undefined,
        toStatus: st,
        changedAt: new Date(now.getTime() - (chain.length - stepIdx) * 86400_000 * 3).toISOString(),
      });
    });
  });

  // 8 Habits + 45 days of logs
  const habitSeeds = [
    { id: 'hab_1', name: 'Exercise', icon: 'Dumbbell', color: '#10B981', dailyTarget: 30, unit: 'mins', freq: 'scheduled' as const, days: [1, 2, 3, 4, 5, 6] },
    { id: 'hab_2', name: 'Drink Water', icon: 'Droplets', color: '#06B6D4', dailyTarget: 8, unit: 'glasses', freq: 'daily' as const, days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'hab_3', name: 'Read', icon: 'BookOpen', color: '#8B5CF6', dailyTarget: 20, unit: 'pages', freq: 'daily' as const, days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'hab_4', name: 'Study', icon: 'GraduationCap', color: '#2563EB', dailyTarget: 1, unit: 'session', freq: 'scheduled' as const, days: [1, 2, 3, 4, 5] },
    { id: 'hab_5', name: 'Practice Coding', icon: 'Code2', color: '#4F46E5', dailyTarget: 1, unit: 'hour', freq: 'daily' as const, days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'hab_6', name: 'Apply for Jobs', icon: 'Briefcase', color: '#F59E0B', dailyTarget: 2, unit: 'apps', freq: 'scheduled' as const, days: [1, 3, 5] },
    { id: 'hab_7', name: 'Track Expenses', icon: 'Receipt', color: '#059669', dailyTarget: 1, unit: 'log', freq: 'daily' as const, days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'hab_8', name: 'Sleep on Time', icon: 'Moon', color: '#334155', dailyTarget: 1, unit: 'night', freq: 'daily' as const, days: [0, 1, 2, 3, 4, 5, 6] },
  ];

  const habits: Habit[] = habitSeeds.map((h) => ({
    id: h.id,
    name: h.name,
    icon: h.icon,
    color: h.color,
    frequency: h.freq,
    scheduledWeekdays: h.days,
    dailyTarget: h.dailyTarget,
    unit: h.unit,
    startDate: addDaysToBusinessDate(today, -60),
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const habitLogs: HabitLog[] = [];
  let hLogIdx = 1;
  for (let d = 44; d >= 0; d--) {
    const dateStr = addDaysToBusinessDate(today, -d);
    habits.forEach((hab, hIdx) => {
      // High completion for recent streak demonstration
      const shouldComplete = d <= 5 ? (hIdx < 6 || d > 0) : ((d + hIdx * 3) % 5 !== 0);
      if (shouldComplete) {
        habitLogs.push({
          id: `hlog_${hLogIdx++}`,
          habitId: hab.id,
          businessDate: dateStr,
          value: hab.dailyTarget,
          completed: true,
          updatedAt: nowIso,
        });
      }
    });
  }

  // 30 Focus Sessions
  const focusSessions: FocusSession[] = Array.from({ length: 30 }, (_, i) => {
    const dayOff = Math.floor(i / 2);
    const bDate = addDaysToBusinessDate(today, -dayOff);
    const taskRef = tasks[i % 10];
    return {
      id: `foc_demo_${i + 1}`,
      sessionKey: `demo_focus_session_${i + 1}`,
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      taskId: taskRef.id,
      taskTitle: taskRef.title,
      startedAt: new Date(now.getTime() - dayOff * 86400_000 - 3600_000).toISOString(),
      completedAt: new Date(now.getTime() - dayOff * 86400_000 - 2100_000).toISOString(),
      businessDate: bDate,
      completed: true,
    };
  });

  // 12 Upcoming Calendar Events
  const events: CalendarEvent[] = [
    { id: 'evt_1', title: 'Weekly Finance Reconciliation', eventDate: today, startTime: '18:30', endTime: '19:00', allDay: false, color: '#10B981', description: 'Review weekly budget adherence', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_2', title: 'Meridian Sprint Review', eventDate: addDaysToBusinessDate(today, 1), startTime: '15:00', endTime: '16:00', allDay: false, color: '#2563EB', location: 'Google Meet', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_3', title: 'Dentist Appointment', eventDate: addDaysToBusinessDate(today, 2), startTime: '09:30', endTime: '10:30', allDay: false, color: '#06B6D4', location: 'Makati Medical Plaza', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_4', title: 'Bayanihan Logistics UAT Walkthrough', eventDate: addDaysToBusinessDate(today, 3), startTime: '14:00', endTime: '15:30', allDay: false, color: '#4F46E5', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_5', title: 'Family Dinner', eventDate: addDaysToBusinessDate(today, 4), startTime: '19:00', endTime: '21:00', allDay: false, color: '#F59E0B', location: 'Quezon City', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_6', title: 'Morning 5K Run at Ayala Triangle', eventDate: addDaysToBusinessDate(today, 5), startTime: '06:30', endTime: '07:30', allDay: false, color: '#10B981', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_7', title: 'Y & B Technology Architecture Sync', eventDate: addDaysToBusinessDate(today, 6), startTime: '10:00', endTime: '11:30', allDay: false, color: '#8B5CF6', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_8', title: 'Monthly Backup & Security Check', eventDate: addDaysToBusinessDate(today, 7), startTime: '20:00', endTime: '20:30', allDay: false, color: '#0F172A', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_9', title: 'Tax & Freelance Receipt Filing', eventDate: addDaysToBusinessDate(today, 10), allDay: true, color: '#EF4444', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_10', title: 'Tech Meetup Manila: Local-First Apps', eventDate: addDaysToBusinessDate(today, 12), startTime: '18:00', endTime: '20:30', allDay: false, color: '#2563EB', location: 'BGC High Street', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_11', title: 'Quarterly Goal Review', eventDate: addDaysToBusinessDate(today, 15), startTime: '11:00', endTime: '12:00', allDay: false, color: '#4F46E5', createdAt: nowIso, updatedAt: nowIso },
    { id: 'evt_12', title: 'Flight Booking Deadline — Palawan', eventDate: addDaysToBusinessDate(today, 19), allDay: true, color: '#06B6D4', createdAt: nowIso, updatedAt: nowIso },
  ];

  await db.transaction(
    'rw',
    [
      db.profiles,
      db.settings,
      db.categories,
      db.accounts,
      db.projects,
      db.milestones,
      db.transactions,
      db.recurringTransactions,
      db.budgets,
      db.savingsGoals,
      db.savingsContributions,
      db.tasks,
      db.subtasks,
      db.notes,
      db.jobApplications,
      db.applicationHistory,
      db.habits,
      db.habitLogs,
      db.focusSessions,
      db.events,
      db.activityLogs,
    ],
    async () => {
      await db.profiles.put(profile);
      await db.settings.put(settings);
      await db.categories.bulkPut(categories);
      await db.accounts.bulkPut(accounts);
      await db.projects.bulkPut(projects);
      await db.milestones.bulkPut(milestones);
      await db.transactions.bulkPut(transactions);
      await db.recurringTransactions.bulkPut(recurringTransactions);
      await db.budgets.bulkPut(budgets);
      await db.savingsGoals.bulkPut(savingsGoals);
      await db.savingsContributions.bulkPut(savingsContributions);
      await db.tasks.bulkPut(tasks);
      await db.subtasks.bulkPut(subtasks);
      await db.notes.bulkPut(notes);
      await db.jobApplications.bulkPut(jobApplications);
      await db.applicationHistory.bulkPut(applicationHistory);
      await db.habits.bulkPut(habits);
      await db.habitLogs.bulkPut(habitLogs);
      await db.focusSessions.bulkPut(focusSessions);
      await db.events.bulkPut(events);
      await db.activityLogs.put({
        id: 'act_demo_seed',
        module: 'system',
        action: 'seed_demo',
        summary: 'Populated 90-day DailyOS demonstration workspace',
        createdAt: nowIso,
      });
    }
  );
}
