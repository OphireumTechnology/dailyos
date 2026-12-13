import type { DailyOSDatabase } from '../database/database';
import type { AppNotification } from '../types/database';
import { addDaysToBusinessDate, diffBusinessDays, getTodayBusinessDate } from '../utilities/dates';
import { createId } from '../utilities/identifiers';
import { calculateBudgetStatus } from './budgetSavingsRecurringService';

/**
 * Generates deduplicated local notifications for overdue tasks, budget alerts,
 * upcoming/overdue bills, upcoming interviews, savings deadlines, and 7-day backup reminders.
 */
export async function syncLocalNotifications(db: DailyOSDatabase): Promise<number> {
  const settings = await db.settings.get('primary');
  if (!settings) return 0;

  const today = getTodayBusinessDate(settings.timezone);
  const next3 = addDaysToBusinessDate(today, 3);
  const nowIso = new Date().toISOString();

  const candidates: Array<Omit<AppNotification, 'id' | 'read' | 'dismissed' | 'createdAt'>> = [];

  const next2 = addDaysToBusinessDate(today, 2);
  const next7 = addDaysToBusinessDate(today, 7);

  // 1. Overdue & upcoming tasks
  if (settings.notificationPrefs.tasks) {
    const tasks = await db.tasks.toArray();
    const overdueTasks = tasks.filter(
      (t) => !t.archived && !['completed', 'cancelled'].includes(t.status) && t.dueDate && t.dueDate < today
    );
    if (overdueTasks.length > 0) {
      candidates.push({
        dedupeKey: `overdue_tasks_${today}_${overdueTasks.length}`,
        category: 'task',
        severity: 'warning',
        title: `${overdueTasks.length} overdue ${overdueTasks.length === 1 ? 'task' : 'tasks'}`,
        message: `Top priority: "${overdueTasks[0].title}" was due on ${overdueTasks[0].dueDate}.`,
        route: '/tasks',
        entityId: overdueTasks[0].id,
      });
    }

    const upcomingTasks = tasks.filter(
      (t) =>
        !t.archived &&
        !['completed', 'cancelled'].includes(t.status) &&
        t.dueDate &&
        t.dueDate >= today &&
        t.dueDate <= next2
    );
    for (const ut of upcomingTasks.slice(0, 5)) {
      candidates.push({
        dedupeKey: `task_upcoming_${ut.id}_${ut.dueDate}`,
        category: 'task',
        severity: 'info',
        title: `Upcoming task deadline: ${ut.title}`,
        message: ut.dueDate === today ? 'Due today.' : `Due on ${ut.dueDate}.`,
        route: '/tasks',
        entityId: ut.id,
      });
    }
  }

  // 2. Upcoming & overdue recurring bills
  if (settings.notificationPrefs.bills) {
    const recurring = await db.recurringTransactions.where('status').equals('active').toArray();
    for (const r of recurring) {
      if (r.type !== 'expense') continue;
      if (r.nextDueDate < today) {
        candidates.push({
          dedupeKey: `bill_overdue_${r.id}_${r.nextDueDate}`,
          category: 'bill',
          severity: 'danger',
          title: `Overdue bill: ${r.name}`,
          message: `Due on ${r.nextDueDate}. Review and mark as paid in Recurring Bills.`,
          route: '/recurring',
          entityId: r.id,
        });
      } else if (r.nextDueDate <= addDaysToBusinessDate(today, r.reminderDays || 3)) {
        candidates.push({
          dedupeKey: `bill_upcoming_${r.id}_${r.nextDueDate}`,
          category: 'bill',
          severity: 'info',
          title: `Upcoming bill: ${r.name}`,
          message: `Scheduled for ${r.nextDueDate}.`,
          route: '/recurring',
          entityId: r.id,
        });
      }
    }
  }

  // 3. Budget thresholds
  if (settings.notificationPrefs.budgets) {
    const budgets = await db.budgets.toArray();
    const transactions = await db.transactions.toArray();
    for (const b of budgets.filter((item) => item.active)) {
      const st = calculateBudgetStatus(b, transactions, settings, today);
      if (st.percentUsed >= 100) {
        candidates.push({
          dedupeKey: `budget_exceeded_${b.id}_${st.rangeStart}`,
          category: 'budget',
          severity: 'danger',
          title: `Budget exceeded: ${b.name}`,
          message: `You have reached ${st.percentUsed}% of your allocated budget.`,
          route: '/budgets',
          entityId: b.id,
        });
      } else if (st.percentUsed >= (b.criticalThreshold || 90)) {
        candidates.push({
          dedupeKey: `budget_critical_${b.id}_${st.rangeStart}`,
          category: 'budget',
          severity: 'warning',
          title: `Budget alert: ${b.name}`,
          message: `You have used ${st.percentUsed}% of your allocated budget.`,
          route: '/budgets',
          entityId: b.id,
        });
      }
    }
  }

  // 4. Upcoming interviews
  if (settings.notificationPrefs.interviews) {
    const apps = await db.jobApplications.toArray();
    for (const app of apps) {
      if (
        app.interviewDate &&
        app.interviewDate >= today &&
        app.interviewDate <= next3 &&
        !['rejected', 'withdrawn', 'hired'].includes(app.status)
      ) {
        candidates.push({
          dedupeKey: `interview_${app.id}_${app.interviewDate}`,
          category: 'interview',
          severity: 'info',
          title: `Interview with ${app.company}`,
          message: `${app.jobTitle} on ${app.interviewDate}${app.interviewTime ? ` at ${app.interviewTime}` : ''}.`,
          route: '/applications',
          entityId: app.id,
        });
      }
    }
  }

  // 4b. Savings goal deadlines within 7 days
  const goals = await db.savingsGoals.filter((g) => g.status === 'active').toArray();
  if (goals.length > 0) {
    const contribs = await db.savingsContributions.toArray();
    for (const g of goals) {
      if (!g.targetDate || g.targetDate < today || g.targetDate > next7) continue;
      const saved = contribs
        .filter((c) => c.goalId === g.id)
        .reduce((sum, c) => sum + c.amountMinor, 0);
      if (saved < g.targetAmountMinor) {
        candidates.push({
          dedupeKey: `savings_deadline_${g.id}_${g.targetDate}`,
          category: 'savings',
          severity: 'info',
          title: `Savings goal target approaching: ${g.name}`,
          message: `Target date is ${g.targetDate}. Review contributions in Savings Goals.`,
          route: '/savings',
          entityId: g.id,
        });
      }
    }
  }

  // 5. 7-day backup reminder
  const daysSinceBackup = settings.lastBackupAt
    ? diffBusinessDays(today, settings.lastBackupAt.slice(0, 10))
    : 8;
  if (daysSinceBackup >= 7) {
    candidates.push({
      dedupeKey: `backup_reminder_${today.slice(0, 7)}`,
      category: 'backup',
      severity: 'info',
      title: 'Local backup recommended',
      message: 'Browser storage is device-specific. Export a JSON backup to protect your records.',
      route: '/backup',
    });
  }

  let added = 0;
  for (const item of candidates) {
    const existing = await db.notifications.where('dedupeKey').equals(item.dedupeKey).first();
    if (!existing) {
      await db.notifications.put({
        ...item,
        id: createId('ntf'),
        read: false,
        dismissed: false,
        createdAt: nowIso,
      });
      added++;
    }
  }
  return added;
}

export function sendLocalBrowserNotification(title: string, body: string): void {
  try {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      new window.Notification(title, { body });
    }
  } catch {
    // Browser notifications unavailable or blocked
  }
}

