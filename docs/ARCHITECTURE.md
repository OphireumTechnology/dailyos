# DailyOS 2.0 Architecture

## Overview

DailyOS 2.0 is a **static, offline-first Single Page Application & Progressive Web App (PWA)** built with React 19, TypeScript (strict mode), Vite, Tailwind CSS v4, Dexie.js (IndexedDB), and Zustand.

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Presentation Layer                           │
│  HashRouter · 18 Lazy-Loaded Modules · AppLayout · Modals · Charts   │
├──────────────────────────────────────────────────────────────────────┤
│                     State & Reactivity Layer                         │
│   Dexie useLiveQuery (persistent)  │  Zustand (UI & workspace state) │
├──────────────────────────────────────────────────────────────────────┤
│                       Domain Services Layer                          │
│  financeService · budgetSavingsRecurringService · smartEntryService  │
│  productivityService · analyticsService · reportService · backupSvc  │
├──────────────────────────────────────────────────────────────────────┤
│                  Local Persistence Layer (IndexedDB)                 │
│     dailyos_personal (25 stores)   │   dailyos_demo (25 stores)      │
├──────────────────────────────────────────────────────────────────────┤
│                         PWA / Offline Shell                          │
│     vite-plugin-pwa (Workbox) · Web App Manifest · Local Fonts       │
└──────────────────────────────────────────────────────────────────────┘
```

## Key Architectural Decisions

1. **Integer Minor Units (Centavos)**: All monetary amounts are stored as safe integers (`amountMinor`, `openingBalanceMinor`, `targetAmountMinor`) to eliminate IEEE-754 floating-point drift (`0.1 + 0.2 !== 0.3`).
2. **Strict Workspace Isolation**: Personal data lives in `dailyos_personal` and synthetic demo data lives in `dailyos_demo`. Switching workspaces swaps the Dexie database instance without ever mixing tables.
3. **Static GitHub Pages Routing**: Uses `HashRouter` (`#/overview`, `#/finance`, etc.) with configurable Vite `base` (`VITE_BASE_PATH=/dailyos/` for GitHub Pages, `/` for local dev) so deep links and page refreshes never return 404 on static hosts.
4. **Offline-First Assets**: Both UI (`Plus Jakarta Sans`) and numeric (`JetBrains Mono`) fonts are bundled locally via `@fontsource` rather than fetched from external CDNs.
5. **Lazy Heavy Dependencies**: `exceljs` and `jspdf` / `jspdf-autotable` are dynamically imported only when the user initiates an Excel or PDF export, keeping initial route bundles lean.
6. **Security & Sanitization**:
   - Markdown previews pass through `marked` + `DOMPurify`.
   - External URLs are restricted to `http:` / `https:`.
   - Spreadsheet/CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`).
