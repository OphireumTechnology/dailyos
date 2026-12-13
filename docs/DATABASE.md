# DailyOS 2.0 Database Design (`Dexie.js` / IndexedDB)

DailyOS 2.0 runs **two completely isolated IndexedDB databases** sharing an identical 25-store schema (`SCHEMA_VERSION = 1`):

- `dailyos_personal` — Private user workspace.
- `dailyos_demo` — Isolated 90-day synthetic exploration workspace.

## 25 Object Stores

| # | Store | Primary & Indexed Keys | Purpose |
|---|-------|------------------------|---------|
| 1 | `profiles` | `id` (`'primary'`) | User display name, initials, onboarding flag |
| 2 | `settings` | `id` (`'primary'`) | Currency, locale, timezone, budgets, theme, privacy, prefs |
| 3 | `accounts` | `id, type, archived` | Financial accounts (Cash, Bank, GCash, Maya, Savings, etc.) |
| 4 | `categories` | `id, kind, archived` | Income & expense categories (28 defaults + custom) |
| 5 | `transactions` | `id, type, status, accountId, destinationAccountId, categoryId, projectId, transactionDate, recurrenceId, occurrenceKey` | Centavo-exact posted/pending/cancelled ledger |
| 6 | `recurringTransactions` | `id, status, nextDueDate, accountId, categoryId` | Recurring bills & income schedules |
| 7 | `recurringOccurrences` | `id, &occurrenceKey, [recurrenceId+occurrenceDate], recurrenceId, status` | Idempotency ledger preventing duplicate bill postings |
| 8 | `budgets` | `id, period, categoryId, active` | Daily, weekly, monthly, custom, and category limits |
| 9 | `savingsGoals` | `id, status, linkedAccountId` | Financial target goals |
| 10 | `savingsContributions` | `id, goalId, linkedTransactionId, contributionDate` | Goal contributions & withdrawals (single-counted) |
| 11 | `tasks` | `id, status, priority, dueDate, projectId, archived` | Personal & project tasks |
| 12 | `subtasks` | `id, taskId` | Checklist items linked to tasks |
| 13 | `recurringTasks` | `id, active, nextDueDate` | Recurring task templates |
| 14 | `notes` | `id, category, pinned, favorite, trashed, projectId, updatedAt` | Markdown notes with soft-delete trash |
| 15 | `projects` | `id, status, archived, deadline` | Initiatives with budget & task tracking |
| 16 | `milestones` | `id, projectId, completed` | Project checkpoint milestones |
| 17 | `jobApplications` | `id, status, company, applicationDate, interviewDate` | Career pipeline records |
| 18 | `applicationHistory` | `id, applicationId, toStatus, changedAt` | Immutable stage progression audit trail |
| 19 | `events` | `id, date` | Personal calendar events |
| 20 | `habits` | `id, category, archived` | Daily & weekday-scheduled habits |
| 21 | `habitLogs` | `id, &[habitId+businessDate], habitId, businessDate` | Unique daily habit check-in log |
| 22 | `focusSessions` | `id, &sessionKey, businessDate, taskId` | Duplicate-safe Pomodoro / Deep Work sessions |
| 23 | `activeTimers` | `id` | Persisted active focus timer state |
| 24 | `notifications` | `id, &dedupeKey, category, read, dismissed, createdAt` | Local deduplicated alerts |
| 25 | `activityLogs` | `id, module, createdAt` | Local audit trail of key actions |

## Integrity Guarantees

- **Transfers** never count toward income or expenses; they subtract from `accountId` and add to `destinationAccountId`.
- **Pending & Cancelled transactions** never modify actual account balances.
- **Backup & Restore** runs inside a single Dexie read/write transaction across all 25 tables so failed imports roll back atomically without corrupting existing records.
