import { afterEach, describe, expect, it } from 'vitest';
import { createIsolatedDatabase, type DailyOSDatabase } from '../database/database';
import { initializePersonalWorkspace } from '../database/seed/defaults';
import { seedDemoWorkspace } from '../database/seed/demoSeed';
import {
  exportDatabaseBackup,
  restoreDatabaseBackup,
  validateBackupJson,
} from '../services/backupService';
import {
  calculateHabitStats,
  calculateJobAnalytics,
  calculateProjectStats,
  logHabitProgress,
  recordFocusSession,
  saveHabit,
  saveJobApplication,
  saveNote,
  saveProject,
  saveTask,
  setTaskStatus,
  updateJobApplicationStatus,
} from '../services/productivityService';
import { buildReportData, REPORT_CATALOG, type ReportDataset } from '../services/reportService';
import {
  isValidSafeUrl,
  renderSafeMarkdown,
  sanitizeSpreadsheetCell,
} from '../utilities/validation';

const openDbs: DailyOSDatabase[] = [];

async function makeDb(label: string): Promise<DailyOSDatabase> {
  const db = createIsolatedDatabase(`test_prod_${label}_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  openDbs.push(db);
  await initializePersonalWorkspace(db, {
    displayName: 'Productivity Tester',
    language: 'en',
    currency: 'PHP',
    locale: 'en-PH',
    timezone: 'Asia/Manila',
    openingBalances: { cash: 0, bank: 0, gcash: 0, maya: 0, savings: 0 },
    monthlyIncomeTargetMinor: 5000000,
    dailyBudgetMinor: 100000,
    monthlyBudgetMinor: 2500000,
    defaultTaskPriority: 'medium',
    workStartTime: '09:00',
    workEndTime: '18:00',
    focusDurationMinutes: 25,
    weekStartDay: 1,
    theme: 'light',
  });
  return db;
}

afterEach(async () => {
  while (openDbs.length > 0) {
    const db = openDbs.pop()!;
    db.close();
    await db.delete();
  }
});

describe('Section 37 Productivity Acceptance Scenario, Backup Integrity & Security', () => {
  it('completes full Section 37 productivity lifecycle + export/restore round-trip', async () => {
    const db = await makeDb('sec37');

    // 1. Create a project and add 5 linked tasks
    const project = await saveProject(db, {
      name: 'DailyOS 2.0 Launch',
      description: 'Release milestone tracking',
      category: 'Software Development',
      status: 'development',
      priority: 'high',
      estimatedBudgetMinor: 1000000,
      contractValueMinor: 2500000,
    });

    const tasks = [];
    for (let i = 1; i <= 5; i++) {
      tasks.push(
        await saveTask(db, {
          title: `Milestone task ${i}`,
          priority: 'high',
          status: 'todo',
          projectId: project.id,
          tags: ['launch'],
        })
      );
    }

    // 2. Complete 2 tasks -> project progress = 40%
    await setTaskStatus(db, tasks[0].id, 'completed');
    await setTaskStatus(db, tasks[1].id, 'completed');
    let stats = calculateProjectStats(project, await db.tasks.toArray(), []);
    expect(stats.progressPercent).toBe(40);

    // 3. Complete 1 more -> 60%
    await setTaskStatus(db, tasks[2].id, 'completed');
    stats = calculateProjectStats(project, await db.tasks.toArray(), []);
    expect(stats.progressPercent).toBe(60);

    // 4. Reopen 1 task -> 40%
    await setTaskStatus(db, tasks[2].id, 'in_progress');
    stats = calculateProjectStats(project, await db.tasks.toArray(), []);
    expect(stats.progressPercent).toBe(40);

    // Cancelled tasks must be excluded from eligible task denominator
    await setTaskStatus(db, tasks[4].id, 'cancelled');
    stats = calculateProjectStats(project, await db.tasks.toArray(), []);
    expect(stats.totalEligibleTasks).toBe(4);
    expect(stats.completedEligibleTasks).toBe(2);
    expect(stats.progressPercent).toBe(50);

    // 5. Create a note and verify persistence
    const note = await saveNote(db, {
      title: 'Release Checklist',
      content: '# Ready\n- Verify offline mode\n- Check backups',
      category: 'Work',
      tags: ['release'],
      color: '#2563EB',
      pinned: true,
      favorite: true,
      archived: false,
      trashed: false,
    });
    expect((await db.notes.get(note.id))?.title).toBe('Release Checklist');

    // 6. Create job applications (1 saved + 1 applied -> initial_interview) and verify funnel
    await saveJobApplication(db, {
      company: 'Saved Co',
      jobTitle: 'Product Engineer',
      source: 'LinkedIn',
      employmentType: 'full_time',
      workArrangement: 'remote',
      status: 'saved',
      currency: 'PHP',
    });
    const app = await saveJobApplication(db, {
      company: 'Ophireum Labs',
      jobTitle: 'Senior Frontend Engineer',
      source: 'Company Website',
      employmentType: 'full_time',
      workArrangement: 'hybrid',
      status: 'applied',
      applicationDate: '2026-06-10',
      interviewDate: '2026-06-18',
      currency: 'PHP',
    });
    await updateJobApplicationStatus(db, app.id, 'initial_interview', 'Technical screen scheduled');

    const analytics = calculateJobAnalytics(
      await db.jobApplications.toArray(),
      await db.applicationHistory.toArray()
    );
    // Saved applications must NEVER be counted as submitted
    expect(analytics.savedCount).toBe(1);
    expect(analytics.totalSubmitted).toBe(1);
    expect(analytics.reachedInterviewCount).toBe(1);
    expect(analytics.interviewConversionRate).toBe(100);

    // 7. Complete a habit and verify streak calculation across consecutive scheduled days
    const habit = await saveHabit(db, {
      name: 'Morning Run',
      icon: 'Dumbbell',
      color: '#10B981',
      frequency: 'daily',
      scheduledWeekdays: [0, 1, 2, 3, 4, 5, 6],
      dailyTarget: 1,
      unit: 'session',
      startDate: '2026-06-01',
      active: true,
    });
    await logHabitProgress(db, habit.id, '2026-06-13', 1);
    await logHabitProgress(db, habit.id, '2026-06-14', 1);
    await logHabitProgress(db, habit.id, '2026-06-15', 1);

    const hStats = calculateHabitStats(habit, await db.habitLogs.toArray(), '2026-06-15');
    expect(hStats.currentStreak).toBe(3);
    expect(hStats.longestStreak).toBe(3);
    expect(hStats.todayCompleted).toBe(true);

    // 8. Record a focus session and verify duplicate suppression by sessionKey
    const f1 = await recordFocusSession(db, {
      sessionKey: 'foc_unique_001',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      taskId: tasks[0].id,
      taskTitle: tasks[0].title,
      startedAt: '2026-06-15T09:00:00.000Z',
      completedAt: '2026-06-15T09:25:00.000Z',
      businessDate: '2026-06-15',
      completed: true,
    });
    expect(f1.duplicate).toBe(false);
    const f2 = await recordFocusSession(db, {
      sessionKey: 'foc_unique_001',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      taskId: tasks[0].id,
      taskTitle: tasks[0].title,
      startedAt: '2026-06-15T09:00:00.000Z',
      completedAt: '2026-06-15T09:25:00.000Z',
      businessDate: '2026-06-15',
      completed: true,
    });
    expect(f2.duplicate).toBe(true);
    expect(await db.focusSessions.count()).toBe(1);

    // 9. Export full backup, validate, and restore into a brand new isolated database
    const backup = await exportDatabaseBackup(db, 'personal');
    const validation = validateBackupJson(JSON.stringify(backup), 'personal');
    expect(validation.valid).toBe(true);
    expect(validation.errors).toHaveLength(0);

    const targetDb = await makeDb('sec37_restore');
    const restored = await restoreDatabaseBackup(targetDb, validation.payload!);
    expect(restored.verifiedCounts.projects).toBe(1);
    expect(restored.verifiedCounts.tasks).toBe(5);
    expect(restored.verifiedCounts.notes).toBe(1);
    expect(restored.verifiedCounts.jobApplications).toBe(2);
    expect(restored.verifiedCounts.habits).toBe(1);
    expect(restored.verifiedCounts.focusSessions).toBe(1);

    // 10. Verify invalid/corrupt backup JSON is rejected without touching existing data
    const corruptReport = validateBackupJson('{"application":"WrongApp","schemaVersion":99}', 'personal');
    expect(corruptReport.valid).toBe(false);
    expect(corruptReport.errors.length).toBeGreaterThan(0);
    expect(await targetDb.tasks.count()).toBe(5);
  });

  it('seeds complete 90-day Demo Workspace and generates all 14 reports cleanly', async () => {
    const demoDb = createIsolatedDatabase(`test_demo_${Date.now()}`);
    openDbs.push(demoDb);
    await seedDemoWorkspace(demoDb, true);

    expect(await demoDb.accounts.count()).toBe(5);
    expect(await demoDb.transactions.count()).toBeGreaterThanOrEqual(150);
    expect(await demoDb.projects.count()).toBe(6);
    expect(await demoDb.jobApplications.count()).toBe(15);
    expect(await demoDb.habits.count()).toBe(8);
    expect(await demoDb.focusSessions.count()).toBe(30);

    const dataset: ReportDataset = {
      settings: (await demoDb.settings.get('primary'))!,
      accounts: await demoDb.accounts.toArray(),
      categories: await demoDb.categories.toArray(),
      transactions: await demoDb.transactions.toArray(),
      budgets: await demoDb.budgets.toArray(),
      savingsGoals: await demoDb.savingsGoals.toArray(),
      savingsContributions: await demoDb.savingsContributions.toArray(),
      recurringTransactions: await demoDb.recurringTransactions.toArray(),
      projects: await demoDb.projects.toArray(),
      tasks: await demoDb.tasks.toArray(),
      habits: await demoDb.habits.toArray(),
      habitLogs: await demoDb.habitLogs.toArray(),
      focusSessions: await demoDb.focusSessions.toArray(),
      jobApplications: await demoDb.jobApplications.toArray(),
    };

    expect(REPORT_CATALOG).toHaveLength(14);
    for (const def of REPORT_CATALOG) {
      const generated = buildReportData(def.id, dataset, '2025-01-01', '2027-12-31');
      expect(generated.columns.length).toBeGreaterThan(0);
      expect(generated.title).toBeTruthy();
    }
  });

  it('enforces CSV formula-injection protection, safe URL validation, and XSS-safe Markdown rendering', () => {
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe(`'=CMD("calc")`);
    expect(sanitizeSpreadsheetCell('+SUM(A1:A2)')).toBe(`'+SUM(A1:A2)`);
    expect(sanitizeSpreadsheetCell('-100+200')).toBe(`'-100+200`);
    expect(sanitizeSpreadsheetCell('@HYPERLINK("http://evil")')).toBe(`'@HYPERLINK("http://evil")`);
    expect(sanitizeSpreadsheetCell('Normal Coffee')).toBe('Normal Coffee');

    expect(isValidSafeUrl('https://ophireumtechnology.github.io/dailyos/')).toBe(true);
    expect(isValidSafeUrl('http://localhost:3000')).toBe(true);
    expect(isValidSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isValidSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false);

    const rendered = renderSafeMarkdown('# Safe\n<script>window.pwned=1</script><img src=x onerror=alert(1)>');
    expect(rendered).toContain('<h1>Safe</h1>');
    expect(rendered).not.toContain('<script');
    expect(rendered).not.toContain('onerror');
  });
});
