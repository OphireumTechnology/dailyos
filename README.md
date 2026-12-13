# DailyOS 2.0

**Engineered by Y & B Technology**  
*Organize your day. Manage your money. Achieve your goals.*

DailyOS 2.0 is an offline-first **Personal Productivity & Financial Intelligence Progressive Web App (PWA)** designed to run completely locally in your browser with IndexedDB persistence—requiring zero mandatory login, zero paid APIs, zero subscriptions, and zero cloud tracking.

- **Repository**: `OphireumTechnology/dailyos`
- **GitHub Pages Target**: `https://ophireumtechnology.github.io/dailyos/`
- **Default Configuration**: `PHP` (`en-PH`), `Asia/Manila` (multi-currency & multi-timezone supported)

---

## Core Modules (18 Integrated Workspaces)

1. **Executive Overview (`#/overview`)** — Unified KPI summary, daily focus, upcoming bills/interviews, budget gauges, habit pulse, and deterministic local insights.
2. **Tasks (`#/tasks`)** — List, Kanban (drag-and-drop), Calendar, and Priority Matrix views with subtasks, priorities, and project linking.
3. **Notes (`#/notes`)** — Split-pane Markdown editor with DOMPurify-sanitized preview, pinning, favorites, categories, tags, and trash/restore.
4. **Projects (`#/projects`)** — Project portfolio with milestones, eligible-task completion tracking, linked notes, and linked expense budget monitoring.
5. **Calendar (`#/calendar`)** — Unified monthly/weekly schedule aggregating tasks, recurring bills, interviews, savings deadlines, and personal events.
6. **PocketFlow Finance (`#/finance`)** — Personal finance command center with centavo-exact balances, daily/monthly budgets, category breakdown, and cashflow charts.
7. **Transactions (`#/transactions`)** — Full financial ledger supporting expenses, income, transfers, multi-filtering, search, edit, duplicate, bulk delete, and CSV export.
8. **Accounts (`#/accounts`)** — Cash, Bank, GCash, Maya, Savings, Credit, and Investment accounts with opening balances, overdraft prediction, and archiving.
9. **Budgets (`#/budgets`)** — Daily, weekly, monthly, custom, and category budgets with green/yellow/orange/red health indicators and projected pending spend.
10. **Savings Goals (`#/savings`)** — Target progress tracking with linked account transfers (single-counted) or manual allocations and monthly pacing estimates.
11. **Recurring Bills (`#/recurring`)** — Duplicate-safe recurring schedules (`occurrenceKey`), auto-post catch-up, skip/mark-paid actions, and shorter-month date clamping.
12. **Job Applications (`#/applications`)** — Kanban and table career pipeline with stage history audit trail and funnel analytics (excluding saved jobs from submitted counts).
13. **Habits (`#/habits`)** — Daily and weekday-scheduled habit tracker with streak computation, progress targets, and 30-day heatmaps.
14. **Focus Timer (`#/focus`)** — Pomodoro, Deep Work, Short/Long Break, and Custom countdown timer with task linking and duplicate-safe session logging.
15. **Analytics (`#/analytics`)** — Cross-domain financial and productivity charts paired with deterministic offline rule-based insights.
16. **Reports (`#/reports`)** — 14 structured reports exportable to **Excel (`.xlsx`)**, **PDF (`.pdf`)**, **formula-safe CSV (`.csv`)**, **JSON (`.json`)**, and **Print**.
17. **Backup & Restore (`#/backup`)** — Full 25-store JSON snapshot export, strict validation with foreign-key checks, atomic rollback-safe restore, and workspace reset.
18. **Settings (`#/settings`)** — Profile, currency/locale/timezone, financial month start day, theme & accent, privacy masking, notification preferences, and PWA install controls.

---

## Offline Smart Entry (English + Filipino)

Press **Smart Entry** in the topbar or quick-add menu to parse natural-language phrases offline with an editable preview before saving:

- `"Spent 250 on lunch and 150 on transportation."`
- `"Nakareceive ako ng 25000 na sahod."`
- `"Nagbayad ng 1500 sa kuryente gamit ang GCash."`
- `"Bought groceries worth ₱1,250.50 yesterday."`

---

## Development & Verification Commands

```bash
npm install
npm run dev          # Local development server on port 3000
npm run typecheck    # Strict TypeScript checking
npm run lint         # TypeScript / syntax check
npm run test         # Vitest unit & integration test suite
npm run build        # Production build (default base: /)
VITE_BASE_PATH=/dailyos/ npm run build  # GitHub Pages production build
```

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md)
- [IndexedDB Schema & Database Design](docs/DATABASE.md)
- [User Guide](docs/USER_GUIDE.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Testing & Acceptance Matrix](docs/TESTING.md)
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)
- [Release Report](docs/RELEASE_REPORT.md)
