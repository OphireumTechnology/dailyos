# DailyOS 2.0 Testing Strategy & Acceptance Scenarios

## Test Stack

- **Runner**: Vitest (`vitest.config.ts`)
- **DOM Environment**: `jsdom` + `@testing-library/react` + `@testing-library/jest-dom` + `ResizeObserver` test stub
- **IndexedDB Fidelity**: `fake-indexeddb/auto` running real Dexie transactions, indexes, and compound unique keys against isolated per-test databases.

## Test Suites (6 Files — 26 Tests)

1. `src/tests/financialEngine.test.ts` (4 tests)
   - Centavo integer minor unit precision (`toMinorUnits`, `fromMinorUnits`, `formatMoney`, privacy masking).
   - **Section 36 Financial Acceptance Scenario** (exact step-by-step verification of Salary `+50,000`, Lunch `-250`, Transport `-150`, Coffee `-50`, Transfer `5,000` Cash->Savings, Coffee Edit `50->100`, Coffee Delete, plus Daily/Monthly remaining budgets and zero-income `N/A` savings rate).
   - Pending & cancelled transaction exclusion from posted balances, overdraft prediction, same-account transfer rejection.
   - Category budget health thresholds & projected pending spend, single-counted linked savings goal transfers, duplicate-safe recurring bill `occurrenceKey`, shorter-month clamping (Jan 31 -> Feb 28/29), and idempotent auto-post catch-up.
2. `src/tests/smartEntry.test.ts` (5 tests)
   - All 4 required English & Filipino natural-language examples, plus `GCash` vs `Cash` word-boundary disambiguation.
   - Missing amount safety (never invented; flagged in `uncertainFields`).
3. `src/tests/productivityAndBackup.test.ts` (3 tests)
   - **Section 37 Productivity Acceptance Scenario** (Project + 5 tasks -> complete 2 = 40% -> complete 3rd = 60% -> reopen 1 = 40% -> cancelled exclusion -> note persistence -> job funnel excluding saved from submitted -> habit streaks -> duplicate-safe focus session -> full 25-store JSON backup export, validation & atomic restore -> corrupt backup rejection).
   - 90-day Demo Workspace seeder verification and all 14 report generators.
   - Security sanitization: CSV formula injection protection, safe `http:`/`https:` URL validation, and DOMPurify Markdown XSS stripping.
4. `src/tests/modulesAndIntelligence.test.ts` (5 tests)
   - Unified Calendar dynamic aggregation across tasks, project deadlines, job interviews, follow-ups, active bills, savings targets, personal events, and scheduled habits without duplicating into `db.events`.
   - Recurring Tasks (`db.recurringTasks`) idempotent generation, date advancement, pause/resume, archive/restore, and delete.
   - Local Notification Center synthesis & deduplication across overdue/upcoming tasks, overdue/upcoming bills, budgets, interviews, approaching savings targets, and 7-day backup reminders.
   - Deterministic analytics (6-month cashflow, category breakdown, 30-day daily spending, 7-day task productivity) verifying zero fabricated prior-month percentage comparisons when prior spend is zero.
   - Account archive/reactivate, safe category reassignment (`deleteOrReassignCategory`), transaction edit balance recalculation, savings goal archive, and `db.activeTimers` elapsed recovery.
5. `src/tests/uiNavigation.test.tsx` (2 tests)
   - Onboarding Wizard Step 1 -> Step 2 validation -> Step 3 progression.
   - Shared UI primitives (`PageHeader`, `EmptyState`) interaction tests.
6. `src/tests/pageIntegration.test.tsx` (7 tests)
   - Mounts all 18 DailyOS 2.0 module pages plus `GlobalSearchModal` against the seeded 90-day `dailyos_demo` IndexedDB workspace, exercising interactive modals (Customize Overview, Transaction Details, Recurring Task Schedules, Notes Distraction-Free Fullscreen, Job Stage History, Calendar Habit Filter, Focus Timer Start/Pause persistence, Global Search filtering, Settings controls).

## Latest Verified Execution

- **Command**: `npm run test`
- **Result**: **6/6 test files passed — 26 Passed, 0 Failed, 0 Skipped**
- **Note on Browser E2E**: Playwright is not installed in the headless Node container; UI integration coverage is executed via Vitest + React Testing Library + `jsdom` + `fake-indexeddb`.

## Running Tests

```bash
npm run test            # Single CI run
npm run test:watch      # Interactive watch mode
npm run test:coverage   # Coverage report
npm run verify          # Typecheck + lint + test + production build
```
