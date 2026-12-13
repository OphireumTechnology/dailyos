import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { RefreshCw, X } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { AppLayout } from './components/layout/AppLayout';
import { DailyOSLogo } from './components/common/DailyOSLogo';
import { Button } from './components/ui/Primitives';
import { getDatabase } from './database/database';
import { seedDemoWorkspace } from './database/seed/demoSeed';
import { OnboardingWizard } from './features/onboarding/OnboardingWizard';
import { useActiveDb, useSettings, useThemeSync } from './hooks/useAppHooks';
import { processAutoPostRecurring } from './services/budgetSavingsRecurringService';
import { syncLocalNotifications } from './services/notificationService';
import { processDueRecurringTasks } from './services/productivityService';
import { useUIStore } from './stores/uiStore';
import { useWorkspaceStore } from './stores/workspaceStore';
import { getTodayBusinessDate } from './utilities/dates';

// Route-based code splitting for all 18 DailyOS 2.0 modules
const ExecutiveOverviewPage = lazy(() =>
  import('./features/dashboard/ExecutiveOverviewPage').then((m) => ({ default: m.ExecutiveOverviewPage }))
);
const TasksPage = lazy(() =>
  import('./features/tasks/TasksPage').then((m) => ({ default: m.TasksPage }))
);
const NotesPage = lazy(() =>
  import('./features/notes/NotesPage').then((m) => ({ default: m.NotesPage }))
);
const ProjectsPage = lazy(() =>
  import('./features/projects/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
);
const CalendarPage = lazy(() =>
  import('./features/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage }))
);
const PocketFlowPage = lazy(() =>
  import('./features/finance/PocketFlowPage').then((m) => ({ default: m.PocketFlowPage }))
);
const TransactionsPage = lazy(() =>
  import('./features/transactions/TransactionsPage').then((m) => ({ default: m.TransactionsPage }))
);
const AccountsPage = lazy(() =>
  import('./features/accounts/AccountsPage').then((m) => ({ default: m.AccountsPage }))
);
const BudgetsPage = lazy(() =>
  import('./features/budgets/BudgetsPage').then((m) => ({ default: m.BudgetsPage }))
);
const SavingsPage = lazy(() =>
  import('./features/savings/SavingsPage').then((m) => ({ default: m.SavingsPage }))
);
const RecurringBillsPage = lazy(() =>
  import('./features/recurring/RecurringBillsPage').then((m) => ({ default: m.RecurringBillsPage }))
);
const JobApplicationsPage = lazy(() =>
  import('./features/applications/JobApplicationsPage').then((m) => ({ default: m.JobApplicationsPage }))
);
const HabitsPage = lazy(() =>
  import('./features/habits/HabitsPage').then((m) => ({ default: m.HabitsPage }))
);
const FocusTimerPage = lazy(() =>
  import('./features/focus/FocusTimerPage').then((m) => ({ default: m.FocusTimerPage }))
);
const AnalyticsPage = lazy(() =>
  import('./features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const ReportsPage = lazy(() =>
  import('./features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const BackupPage = lazy(() =>
  import('./features/backup/BackupPage').then((m) => ({ default: m.BackupPage }))
);
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
    <div className="w-6 h-6 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#2563EB] animate-spin" />
    <span className="text-xs font-medium">Loading module...</span>
  </div>
);

const NotFoundPage: React.FC = () => (
  <div className="py-20 text-center max-w-md mx-auto">
    <p className="font-mono text-xs font-semibold text-[#2563EB] tracking-wider uppercase">404</p>
    <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">Module not found</h1>
    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
      The requested route does not exist in DailyOS 2.0. Return to your Executive Overview to continue.
    </p>
    <div className="mt-6">
      <Link to="/overview">
        <Button>Back to Executive Overview</Button>
      </Link>
    </div>
  </div>
);

export default function App() {
  useThemeSync();

  const workspace = useWorkspaceStore((s) => s.workspace);
  const db = useActiveDb();
  const settings = useSettings();
  const pushToast = useUIStore((s) => s.pushToast);

  const [updateReady, setUpdateReady] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const [demoSeeding, setDemoSeeding] = useState(false);

  // Query profile with a sentinel so we distinguish "loading" from "absent"
  const profileState = useLiveQuery(
    async () => {
      const profile = await db.profiles.get('primary');
      return { loaded: true, profile: profile ?? null };
    },
    [db],
    { loaded: false, profile: null }
  );

  // Register PWA service worker with controlled user-confirmed update notification
  useEffect(() => {
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setUpdateReady(true);
        },
        onOfflineReady() {
          pushToast({
            title: 'DailyOS is ready for offline use',
            description: 'App assets are cached locally for uninterrupted offline operation.',
            variant: 'info',
          });
        },
      });
      updateSwRef.current = updateSW;
    } catch {
      // Non-browser or test environment without service worker support
    }
  }, [pushToast]);

  // Ensure demo workspace is seeded automatically if user enters demo mode directly
  useEffect(() => {
    if (workspace !== 'demo' || !profileState.loaded || profileState.profile?.onboardingCompleted) {
      return;
    }
    let cancelled = false;
    setDemoSeeding(true);
    void seedDemoWorkspace(getDatabase('demo'), false).finally(() => {
      if (!cancelled) setDemoSeeding(false);
    });
    return () => {
      cancelled = true;
    };
  }, [workspace, profileState.loaded, profileState.profile?.onboardingCompleted]);

  // Run auto-post recurring schedules and local notification synthesis once per active workspace load
  useEffect(() => {
    if (!profileState.loaded || !profileState.profile?.onboardingCompleted) return;
    let cancelled = false;
    const today = getTodayBusinessDate(settings.timezone);
    void (async () => {
      try {
        const posted = await processAutoPostRecurring(db, today);
        if (!cancelled && posted > 0) {
          pushToast({
            title: `Auto-posted ${posted} recurring ${posted === 1 ? 'transaction' : 'transactions'}`,
            variant: 'info',
          });
        }
        await processDueRecurringTasks(db, today);
        await syncLocalNotifications(db);
      } catch {
        // Ignore transient startup errors when switching workspaces rapidly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [db, workspace, profileState.loaded, profileState.profile?.onboardingCompleted, settings.timezone, pushToast]);

  if (!profileState.loaded || demoSeeding) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B14] flex flex-col items-center justify-center gap-4">
        <DailyOSLogo />
        <div className="w-6 h-6 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#2563EB] animate-spin" />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {demoSeeding ? 'Preparing isolated 90-day Demo Workspace...' : 'Opening local IndexedDB workspace...'}
        </p>
      </div>
    );
  }

  if (workspace === 'personal' && !profileState.profile?.onboardingCompleted) {
    return (
      <OnboardingWizard
        onComplete={() => {
          // Dexie live query updates automatically once profile/workspace changes
        }}
      />
    );
  }

  return (
    <HashRouter>
      {updateReady && (
        <div className="fixed bottom-4 left-4 z-50 max-w-sm rounded-xl border border-blue-200 dark:border-blue-800/80 bg-white dark:bg-[#0E1525] shadow-xl p-3.5 flex items-center gap-3">
          <RefreshCw className="w-4 h-4 text-[#2563EB] shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">Update Available</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              A newer version of DailyOS is ready. Reload when convenient.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              void updateSwRef.current?.(true);
            }}
          >
            Reload
          </Button>
          <button
            type="button"
            onClick={() => setUpdateReady(false)}
            aria-label="Dismiss update notification"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <AppLayout>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<ExecutiveOverviewPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/finance" element={<PocketFlowPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/budgets" element={<BudgetsPage />} />
            <Route path="/savings" element={<SavingsPage />} />
            <Route path="/recurring" element={<RecurringBillsPage />} />
            <Route path="/applications" element={<JobApplicationsPage />} />
            <Route path="/habits" element={<HabitsPage />} />
            <Route path="/focus" element={<FocusTimerPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/backup" element={<BackupPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AppLayout>
    </HashRouter>
  );
}
