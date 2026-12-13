import { clearAllTables, getAllTables, SCHEMA_VERSION, type DailyOSDatabase } from '../database/database';
import type { BackupPayload, WorkspaceType } from '../types/database';

export const APP_VERSION = '2.0.0';
const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024; // 25 MB safety guard

export interface BackupValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  payload?: BackupPayload;
  totalRecords: number;
  isCrossWorkspace: boolean;
}

/**
 * Creates a consistent, validated JSON backup snapshot of all 25 stores in a single read transaction.
 */
export async function exportDatabaseBackup(
  db: DailyOSDatabase,
  workspace: WorkspaceType
): Promise<BackupPayload> {
  const tables = getAllTables(db);
  const data = await db.transaction('r', tables, async () => {
    return {
      profiles: await db.profiles.toArray(),
      settings: await db.settings.toArray(),
      accounts: await db.accounts.toArray(),
      categories: await db.categories.toArray(),
      transactions: await db.transactions.toArray(),
      recurringTransactions: await db.recurringTransactions.toArray(),
      recurringOccurrences: await db.recurringOccurrences.toArray(),
      budgets: await db.budgets.toArray(),
      savingsGoals: await db.savingsGoals.toArray(),
      savingsContributions: await db.savingsContributions.toArray(),
      tasks: await db.tasks.toArray(),
      subtasks: await db.subtasks.toArray(),
      recurringTasks: await db.recurringTasks.toArray(),
      notes: await db.notes.toArray(),
      projects: await db.projects.toArray(),
      milestones: await db.milestones.toArray(),
      jobApplications: await db.jobApplications.toArray(),
      applicationHistory: await db.applicationHistory.toArray(),
      events: await db.events.toArray(),
      habits: await db.habits.toArray(),
      habitLogs: await db.habitLogs.toArray(),
      focusSessions: await db.focusSessions.toArray(),
      activeTimers: await db.activeTimers.toArray(),
      notifications: await db.notifications.toArray(),
      activityLogs: await db.activityLogs.toArray(),
    };
  });

  const recordCounts: Record<string, number> = {};
  for (const [key, list] of Object.entries(data)) {
    recordCounts[key] = list.length;
  }

  const nowIso = new Date().toISOString();
  // Update lastBackupAt in settings
  const currentSettings = await db.settings.get('primary');
  if (currentSettings) {
    await db.settings.update('primary', { lastBackupAt: nowIso, updatedAt: nowIso });
  }

  return {
    application: 'DailyOS',
    version: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    workspace,
    exportedAt: nowIso,
    recordCounts,
    data,
  };
}

export function triggerBackupDownload(payload: BackupPayload): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const datePart = payload.exportedAt.slice(0, 10);
  const filename = `dailyos-${payload.workspace}-backup-${datePart}.json`;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Validates raw JSON text before allowing restoration:
 * checks size, JSON syntax, application identity, schemaVersion, required tables,
 * record shapes, and foreign key integrity.
 */
export function validateBackupJson(
  rawText: string,
  targetWorkspace: WorkspaceType
): BackupValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawText || rawText.trim().length === 0) {
    return { valid: false, errors: ['Backup file is empty.'], warnings, totalRecords: 0, isCrossWorkspace: false };
  }

  if (new Blob([rawText]).size > MAX_BACKUP_FILE_BYTES) {
    return { valid: false, errors: ['Backup file exceeds 25 MB limit.'], warnings, totalRecords: 0, isCrossWorkspace: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, errors: ['Invalid JSON syntax — file is not readable.'], warnings, totalRecords: 0, isCrossWorkspace: false };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errors: ['Backup root must be a JSON object.'], warnings, totalRecords: 0, isCrossWorkspace: false };
  }

  const obj = parsed as Partial<BackupPayload>;
  if (obj.application !== 'DailyOS') {
    errors.push('Application identity mismatch: expected "DailyOS".');
  }
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1 || obj.schemaVersion > SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion: ${String(obj.schemaVersion)} (supported: 1..${SCHEMA_VERSION}).`);
  }
  if (!obj.data || typeof obj.data !== 'object') {
    errors.push('Missing "data" payload object.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, totalRecords: 0, isCrossWorkspace: false };
  }

  const data = obj.data!;
  const requiredStores: Array<keyof BackupPayload['data']> = [
    'profiles',
    'settings',
    'accounts',
    'categories',
    'transactions',
    'recurringTransactions',
    'recurringOccurrences',
    'budgets',
    'savingsGoals',
    'savingsContributions',
    'tasks',
    'subtasks',
    'recurringTasks',
    'notes',
    'projects',
    'milestones',
    'jobApplications',
    'applicationHistory',
    'events',
    'habits',
    'habitLogs',
    'focusSessions',
    'activeTimers',
    'notifications',
    'activityLogs',
  ];

  let totalRecords = 0;
  for (const store of requiredStores) {
    const arr = data[store];
    if (!Array.isArray(arr)) {
      errors.push(`Store "${store}" is missing or not an array.`);
    } else {
      totalRecords += arr.length;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, totalRecords: 0, isCrossWorkspace: false };
  }

  // Validate monetary safety & foreign key integrity
  const accountIds = new Set(data.accounts.map((a) => a.id));
  const categoryIds = new Set(data.categories.map((c) => c.id));
  const projectIds = new Set(data.projects.map((p) => p.id));
  const taskIds = new Set(data.tasks.map((t) => t.id));
  const goalIds = new Set(data.savingsGoals.map((g) => g.id));
  const habitIds = new Set(data.habits.map((h) => h.id));
  const appIds = new Set(data.jobApplications.map((j) => j.id));

  for (const tx of data.transactions) {
    if (!tx.id || !Number.isSafeInteger(tx.amountMinor) || tx.amountMinor <= 0) {
      errors.push(`Transaction "${tx.id || 'unknown'}" has an invalid minor unit amount.`);
      break;
    }
    if (!accountIds.has(tx.accountId)) {
      errors.push(`Transaction "${tx.id}" references missing account "${tx.accountId}".`);
      break;
    }
    if (tx.type === 'transfer' && (!tx.destinationAccountId || !accountIds.has(tx.destinationAccountId))) {
      errors.push(`Transfer "${tx.id}" references missing destination account.`);
      break;
    }
    if (tx.categoryId && !categoryIds.has(tx.categoryId)) {
      warnings.push(`Transaction "${tx.id}" references an unknown category "${tx.categoryId}".`);
    }
    if (tx.projectId && !projectIds.has(tx.projectId)) {
      warnings.push(`Transaction "${tx.id}" references an unknown project "${tx.projectId}".`);
    }
  }

  for (const sub of data.subtasks) {
    if (!taskIds.has(sub.taskId)) {
      errors.push(`Subtask "${sub.id}" references missing task "${sub.taskId}".`);
      break;
    }
  }

  for (const contrib of data.savingsContributions) {
    if (!goalIds.has(contrib.goalId)) {
      errors.push(`Savings contribution "${contrib.id}" references missing goal "${contrib.goalId}".`);
      break;
    }
  }

  for (const hlog of data.habitLogs) {
    if (!habitIds.has(hlog.habitId)) {
      errors.push(`Habit log "${hlog.id}" references missing habit "${hlog.habitId}".`);
      break;
    }
  }

  for (const hist of data.applicationHistory) {
    if (!appIds.has(hist.applicationId)) {
      errors.push(`Application history "${hist.id}" references missing job application "${hist.applicationId}".`);
      break;
    }
  }

  const isCrossWorkspace = Boolean(obj.workspace && obj.workspace !== targetWorkspace);
  if (isCrossWorkspace) {
    warnings.push(
      `This backup was exported from the "${obj.workspace}" workspace and will be restored into "${targetWorkspace}".`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    payload: errors.length === 0 ? (obj as BackupPayload) : undefined,
    totalRecords,
    isCrossWorkspace,
  };
}

/**
 * Atomically restores a validated backup payload into the target database.
 * If any step throws, Dexie aborts the transaction and preserves all previous data!
 */
export async function restoreDatabaseBackup(
  db: DailyOSDatabase,
  payload: BackupPayload
): Promise<{ verifiedCounts: Record<string, number> }> {
  const tables = getAllTables(db);

  await db.transaction('rw', tables, async () => {
    for (const table of tables) {
      await table.clear();
    }

    const d = payload.data;
    if (d.profiles.length) await db.profiles.bulkPut(d.profiles);
    if (d.settings.length) await db.settings.bulkPut(d.settings);
    if (d.accounts.length) await db.accounts.bulkPut(d.accounts);
    if (d.categories.length) await db.categories.bulkPut(d.categories);
    if (d.transactions.length) await db.transactions.bulkPut(d.transactions);
    if (d.recurringTransactions.length) await db.recurringTransactions.bulkPut(d.recurringTransactions);
    if (d.recurringOccurrences.length) await db.recurringOccurrences.bulkPut(d.recurringOccurrences);
    if (d.budgets.length) await db.budgets.bulkPut(d.budgets);
    if (d.savingsGoals.length) await db.savingsGoals.bulkPut(d.savingsGoals);
    if (d.savingsContributions.length) await db.savingsContributions.bulkPut(d.savingsContributions);
    if (d.tasks.length) await db.tasks.bulkPut(d.tasks);
    if (d.subtasks.length) await db.subtasks.bulkPut(d.subtasks);
    if (d.recurringTasks.length) await db.recurringTasks.bulkPut(d.recurringTasks);
    if (d.notes.length) await db.notes.bulkPut(d.notes);
    if (d.projects.length) await db.projects.bulkPut(d.projects);
    if (d.milestones.length) await db.milestones.bulkPut(d.milestones);
    if (d.jobApplications.length) await db.jobApplications.bulkPut(d.jobApplications);
    if (d.applicationHistory.length) await db.applicationHistory.bulkPut(d.applicationHistory);
    if (d.events.length) await db.events.bulkPut(d.events);
    if (d.habits.length) await db.habits.bulkPut(d.habits);
    if (d.habitLogs.length) await db.habitLogs.bulkPut(d.habitLogs);
    if (d.focusSessions.length) await db.focusSessions.bulkPut(d.focusSessions);
    if (d.activeTimers.length) await db.activeTimers.bulkPut(d.activeTimers);
    if (d.notifications.length) await db.notifications.bulkPut(d.notifications);
    if (d.activityLogs.length) await db.activityLogs.bulkPut(d.activityLogs);
  });

  // Verify restored record counts
  const verifiedCounts: Record<string, number> = {
    profiles: await db.profiles.count(),
    settings: await db.settings.count(),
    accounts: await db.accounts.count(),
    categories: await db.categories.count(),
    transactions: await db.transactions.count(),
    tasks: await db.tasks.count(),
    notes: await db.notes.count(),
    projects: await db.projects.count(),
    jobApplications: await db.jobApplications.count(),
    habits: await db.habits.count(),
    focusSessions: await db.focusSessions.count(),
  };

  return { verifiedCounts };
}

export async function resetWorkspaceDatabase(db: DailyOSDatabase): Promise<void> {
  await clearAllTables(db);
}
