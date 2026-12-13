import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'motion/react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Menu,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Timer,
  WifiOff,
  X,
} from 'lucide-react';
import { getDatabase } from '../../database/database';
import { seedDemoWorkspace } from '../../database/seed/demoSeed';
import { useActiveDb, useOnlineStatus, useProfile, useSettings } from '../../hooks/useAppHooks';
import { saveTask } from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import type { TaskPriority } from '../../types/database';
import { getTodayBusinessDate } from '../../utilities/dates';
import { DailyOSLogo } from '../common/DailyOSLogo';
import { SmartEntryModal } from '../common/SmartEntryModal';
import { TransactionFormModal } from '../common/TransactionFormModal';
import { PageTransition } from '../ui/DataVisuals';
import { Button, FieldLabel, Input, Modal, PWAInstallButton, Select, ToastStack } from '../ui/Primitives';
import { GlobalSearchModal } from './GlobalSearchModal';
import { MOBILE_BOTTOM_NAV_PATHS, NAV_GROUPS, NAV_ITEMS } from './navigationConfig';
import { NotificationPanel } from './NotificationPanel';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const db = useActiveDb();
  const settings = useSettings();
  const profile = useProfile();
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const navigate = useNavigate();

  const workspace = useWorkspaceStore((s) => s.workspace);
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);

  const mobileDrawerOpen = useUIStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = useUIStore((s) => s.setMobileDrawerOpen);
  const setSearchOpen = useUIStore((s) => s.setSearchOpen);
  const setNotificationsOpen = useUIStore((s) => s.setNotificationsOpen);
  const quickAction = useUIStore((s) => s.quickAction);
  const openQuickAction = useUIStore((s) => s.openQuickAction);
  const closeQuickAction = useUIStore((s) => s.closeQuickAction);
  const pushToast = useUIStore((s) => s.pushToast);

  const [quickFabMenu, setQuickFabMenu] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskPriority, setQuickTaskPriority] = useState<TaskPriority>('medium');
  const [quickTaskDue, setQuickTaskDue] = useState(() => getTodayBusinessDate(settings.timezone));

  useEffect(() => {
    setQuickFabMenu(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!quickFabMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickFabMenu(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickFabMenu]);

  const unreadNotifications =
    useLiveQuery(
      () => db.notifications.filter((n) => !n.read && !n.dismissed).count(),
      [db]
    ) ?? 0;

  const currentNav = NAV_ITEMS.find((n) => n.path === location.pathname);
  const collapsed = settings.sidebarCollapsed;

  const toggleSidebar = async () => {
    await db.settings.update('primary', {
      sidebarCollapsed: !collapsed,
      updatedAt: new Date().toISOString(),
    });
  };

  const toggleTheme = async () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark';
    await db.settings.update('primary', { theme: next, updatedAt: new Date().toISOString() });
  };

  const togglePrivacy = async () => {
    const next = !settings.privacyMode;
    await db.settings.update('primary', {
      privacyMode: next,
      updatedAt: new Date().toISOString(),
    });
    pushToast({
      title: next ? 'Financial amounts hidden' : 'Financial amounts visible',
      description: next ? 'Balances and figures are masked across the workspace.' : undefined,
      variant: 'info',
    });
  };

  const switchWorkspace = async (nextWs: 'personal' | 'demo') => {
    if (nextWs === workspace) return;
    if (nextWs === 'demo') {
      await seedDemoWorkspace(getDatabase('demo'), false);
    }
    setWorkspace(nextWs);
    pushToast({
      title: nextWs === 'demo' ? 'Switched to Demo Workspace' : 'Switched to Personal Workspace',
      description:
        nextWs === 'demo'
          ? 'Demo data is completely isolated from your personal database.'
          : 'Loaded your private personal database.',
      variant: 'info',
    });
  };

  const handleQuickTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    await saveTask(db, {
      title: quickTaskTitle.trim(),
      priority: quickTaskPriority,
      status: 'todo',
      dueDate: quickTaskDue || undefined,
      tags: [],
    });
    setQuickTaskTitle('');
    closeQuickAction();
    pushToast({ title: 'Task added', variant: 'success' });
  };

  const renderSidebarLinks = (isMobile = false) => (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-5" aria-label="Primary Navigation">
      {NAV_GROUPS.map((group) => {
        const items = NAV_ITEMS.filter((i) => i.group === group);
        return (
          <div key={group}>
            {(!collapsed || isMobile) && (
              <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {group}
              </div>
            )}
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => isMobile && setMobileDrawerOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-all duration-150 whitespace-nowrap ${
                        isActive
                          ? 'bg-[var(--dailyos-accent-soft)] text-[var(--dailyos-accent)] dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                      } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  const fabActions = [
    {
      label: 'Add Expense',
      icon: <ArrowUpRight className="w-3.5 h-3.5 text-red-500" />,
      action: () => openQuickAction('expense'),
    },
    {
      label: 'Add Income',
      icon: <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />,
      action: () => openQuickAction('income'),
    },
    {
      label: 'Transfer Funds',
      icon: <ArrowLeftRight className="w-3.5 h-3.5 text-blue-500" />,
      action: () => openQuickAction('transfer'),
    },
    {
      label: 'Smart Entry',
      icon: <Sparkles className="w-3.5 h-3.5 text-indigo-500" />,
      action: () => openQuickAction('smart_entry'),
    },
    {
      label: 'Add Task',
      icon: <CheckSquare className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />,
      action: () => openQuickAction('task'),
    },
    {
      label: 'New Note',
      icon: <FileText className="w-3.5 h-3.5 text-amber-500" />,
      action: () => navigate('/notes'),
    },
    {
      label: 'Start Focus Timer',
      icon: <Timer className="w-3.5 h-3.5 text-emerald-600" />,
      action: () => navigate('/focus'),
    },
  ];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#070B14] text-slate-900 dark:text-slate-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[70px]' : 'w-[252px]'
        }`}
      >
        <div
          className={`h-14 flex items-center border-b border-slate-200/80 dark:border-slate-800/80 shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
          }`}
        >
          <NavLink to="/overview" className="focus-visible:outline-none">
            <DailyOSLogo compact={collapsed} />
          </NavLink>
          {!collapsed && (
            <button
              type="button"
              onClick={() => void toggleSidebar()}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-2.5 pb-1">
            <button
              type="button"
              onClick={() => void toggleSidebar()}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {renderSidebarLinks(false)}

        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 shrink-0">
          {!collapsed ? (
            <div className="space-y-2.5">
              <div className="flex rounded-lg bg-slate-100 dark:bg-[#151F33] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => void switchWorkspace('personal')}
                  className={`flex-1 py-1.5 rounded-md font-medium transition-all cursor-pointer ${
                    workspace === 'personal'
                      ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Personal
                </button>
                <button
                  type="button"
                  onClick={() => void switchWorkspace('demo')}
                  className={`flex-1 py-1.5 rounded-md font-medium transition-all cursor-pointer ${
                    workspace === 'demo'
                      ? 'bg-amber-500 text-slate-950 font-semibold shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Demo
                </button>
              </div>
              <div className="flex items-center justify-between px-1 text-[11px] text-slate-400 dark:text-slate-500">
                <span>Y &amp; B Technology</span>
                <span className="font-mono">v2.0</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void switchWorkspace(workspace === 'personal' ? 'demo' : 'personal')}
              title={`Workspace: ${workspace}. Click to switch.`}
              className={`w-full py-1.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                workspace === 'demo'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {workspace === 'demo' ? 'DEMO' : 'ME'}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/60 backdrop-blur-[2px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileDrawerOpen(false);
            }}
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-[280px] max-w-[85vw] bg-white dark:bg-[#0E1525] h-full flex flex-col border-r border-slate-200 dark:border-slate-800 shadow-2xl"
            >
              <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
                <DailyOSLogo />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarLinks(true)}
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex rounded-lg bg-slate-100 dark:bg-[#151F33] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => void switchWorkspace('personal')}
                    className={`flex-1 py-1.5 rounded-md font-medium cursor-pointer ${
                      workspace === 'personal'
                        ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => void switchWorkspace('demo')}
                    className={`flex-1 py-1.5 rounded-md font-medium cursor-pointer ${
                      workspace === 'demo' ? 'bg-amber-500 text-slate-950 font-semibold shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Demo Mode
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 text-center">DailyOS 2.0 · Y &amp; B Technology</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Visible DEMO MODE bar */}
        {workspace === 'demo' && (
          <div className="bg-amber-400/95 dark:bg-amber-500/95 text-slate-950 px-4 py-1.5 text-xs font-medium flex items-center justify-between gap-3">
            <span className="truncate">
              DEMO MODE — Exploring isolated synthetic 90-day records. Your personal database is untouched.
            </span>
            <button
              type="button"
              onClick={() => void switchWorkspace('personal')}
              className="underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Switch to Personal
            </button>
          </div>
        )}

        {/* Offline Banner */}
        {!isOnline && (
          <div className="bg-slate-900 dark:bg-slate-800 text-white px-4 py-1.5 text-xs flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Offline Mode — All DailyOS features and IndexedDB records continue working locally.</span>
          </div>
        )}

        {/* Topbar */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-[#0E1525]/90 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
                {currentNav?.group || 'DailyOS'}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-slate-900 dark:text-slate-50 truncate">
                {currentNav?.label || 'Workspace'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/90 dark:bg-[#151F33] text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer"
              aria-label="Open global search"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Search or jump...</span>
              <kbd className="hidden md:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-[#0E1525] border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => openQuickAction('smart_entry')}
              title="Offline Smart Entry"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--dailyos-accent)] hover:bg-[var(--dailyos-accent-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Smart Entry</span>
            </button>

            <PWAInstallButton compact />

            {/* Financial Privacy Visibility Toggle */}
            <button
              type="button"
              onClick={() => void togglePrivacy()}
              title={settings.privacyMode ? 'Financial amounts masked — click to reveal' : 'Mask financial amounts'}
              aria-label={settings.privacyMode ? 'Show financial amounts' : 'Mask financial amounts'}
              aria-pressed={settings.privacyMode}
              className={`inline-flex items-center gap-1.5 px-2 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                settings.privacyMode
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {settings.privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {settings.privacyMode && <span className="hidden xl:inline">Masked</span>}
            </button>

            <button
              type="button"
              onClick={() => void toggleTheme()}
              title="Toggle light or dark mode"
              aria-label="Toggle light or dark mode"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Open notification center"
              className="relative p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/settings')}
              title={`${profile?.displayName || 'User'} — Open Settings`}
              className="w-8 h-8 rounded-full bg-[#0F172A] dark:bg-[var(--dailyos-accent)] text-white text-xs font-semibold flex items-center justify-center shrink-0 overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700 cursor-pointer"
            >
              {profile?.avatarDataUrl ? (
                <img
                  src={profile.avatarDataUrl}
                  alt={profile.displayName || 'Profile avatar'}
                  className="w-full h-full object-cover"
                />
              ) : (
                profile?.initials || 'DO'
              )}
            </button>
          </div>
        </header>

        {/* Main Viewport with Smooth Page Transition */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          <PageTransition routeKey={location.pathname}>{children}</PageTransition>
        </main>
      </div>

      {/* Responsive Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0E1525]/95 backdrop-blur-md grid grid-cols-5 px-1"
      >
        {MOBILE_BOTTOM_NAV_PATHS.map((path) => {
          const item = NAV_ITEMS.find((n) => n.path === path)!;
          const Icon = item.icon;
          return (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors min-h-[44px] ${
                  isActive
                    ? 'text-[var(--dailyos-accent)] dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 inset-x-4 h-0.5 rounded-b-full bg-[var(--dailyos-accent)] dark:bg-blue-400" />
                  )}
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="truncate">{item.shortLabel}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Click-outside dismiss backdrop for Floating Quick-Add Menu */}
      {quickFabMenu && (
        <div
          className="fixed inset-0 z-30"
          aria-hidden="true"
          onMouseDown={() => setQuickFabMenu(false)}
        />
      )}

      {/* Floating Quick-Add Transaction & Action Button */}
      <div className="fixed bottom-16 lg:bottom-6 right-4 lg:right-6 z-40 flex flex-col items-end">
        <AnimatePresence>
          {quickFabMenu && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mb-2.5 w-52 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#0E1525] shadow-2xl py-1.5 text-sm origin-bottom-right"
            >
              <div className="px-3.5 py-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800 mb-1">
                Quick Create
              </div>
              {fabActions.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setQuickFabMenu(false);
                    item.action();
                  }}
                  className="w-full flex items-center gap-2.5 text-left px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        <button
          type="button"
          onClick={() => setQuickFabMenu((v) => !v)}
          aria-label="Quick add menu"
          aria-expanded={quickFabMenu}
          className="w-12 h-12 rounded-full bg-[var(--dailyos-accent)] hover:bg-[var(--dailyos-accent-hover)] text-white shadow-lg shadow-blue-950/20 flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer"
        >
          <Plus className={`w-5 h-5 transition-transform duration-200 ${quickFabMenu ? 'rotate-45' : ''}`} />
        </button>
      </div>

      {/* Global Overlays */}
      <GlobalSearchModal />
      <NotificationPanel />
      <ToastStack />

      <TransactionFormModal
        open={quickAction === 'expense' || quickAction === 'income' || quickAction === 'transfer'}
        onClose={closeQuickAction}
        defaultType={
          quickAction === 'income'
            ? 'income'
            : quickAction === 'transfer'
            ? 'transfer'
            : 'expense'
        }
      />

      <SmartEntryModal open={quickAction === 'smart_entry'} onClose={closeQuickAction} />

      <Modal open={quickAction === 'task'} onClose={closeQuickAction} title="Quick Add Task" maxWidth="md">
        <form onSubmit={(e) => void handleQuickTaskSubmit(e)} className="space-y-4">
          <div>
            <FieldLabel htmlFor="qt-title" required>Task Title</FieldLabel>
            <Input
              id="qt-title"
              value={quickTaskTitle}
              onChange={(e) => setQuickTaskTitle(e.target.value)}
              placeholder="What needs to be done?"
              autoFocus
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="qt-prio">Priority</FieldLabel>
              <Select
                id="qt-prio"
                value={quickTaskPriority}
                onChange={(e) => setQuickTaskPriority(e.target.value as TaskPriority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="qt-due">Due Date</FieldLabel>
              <Input id="qt-due" type="date" value={quickTaskDue} onChange={(e) => setQuickTaskDue(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={closeQuickAction}>Cancel</Button>
            <Button type="submit">Add Task</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
