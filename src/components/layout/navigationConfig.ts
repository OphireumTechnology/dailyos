import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  Calendar,
  CheckSquare,
  DownloadCloud,
  FileBarChart2,
  FileText,
  Flame,
  FolderKanban,
  HardDrive,
  Landmark,
  LayoutDashboard,
  PieChart,
  PiggyBank,
  Repeat,
  Settings,
  Timer,
  Wallet,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  group: 'Main Workspace' | 'Financial Management' | 'Personal Development' | 'Intelligence' | 'System';
}

export const NAV_ITEMS: NavItem[] = [
  // Main Workspace
  { path: '/overview', label: 'Executive Overview', shortLabel: 'Overview', icon: LayoutDashboard, group: 'Main Workspace' },
  { path: '/tasks', label: 'My Tasks', shortLabel: 'Tasks', icon: CheckSquare, group: 'Main Workspace' },
  { path: '/notes', label: 'My Notes', shortLabel: 'Notes', icon: FileText, group: 'Main Workspace' },
  { path: '/projects', label: 'My Projects', shortLabel: 'Projects', icon: FolderKanban, group: 'Main Workspace' },
  { path: '/calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar, group: 'Main Workspace' },

  // Financial Management
  { path: '/finance', label: 'PocketFlow', shortLabel: 'PocketFlow', icon: Wallet, group: 'Financial Management' },
  { path: '/transactions', label: 'Transactions', shortLabel: 'Ledger', icon: ArrowLeftRight, group: 'Financial Management' },
  { path: '/accounts', label: 'Financial Accounts', shortLabel: 'Accounts', icon: Landmark, group: 'Financial Management' },
  { path: '/budgets', label: 'Budget Management', shortLabel: 'Budgets', icon: PieChart, group: 'Financial Management' },
  { path: '/savings', label: 'Savings Goals', shortLabel: 'Savings', icon: PiggyBank, group: 'Financial Management' },
  { path: '/recurring', label: 'Recurring Bills', shortLabel: 'Bills', icon: Repeat, group: 'Financial Management' },

  // Personal Development
  { path: '/applications', label: 'Job Applications', shortLabel: 'Jobs', icon: Briefcase, group: 'Personal Development' },
  { path: '/habits', label: 'Habit Tracker', shortLabel: 'Habits', icon: Flame, group: 'Personal Development' },
  { path: '/focus', label: 'Focus Timer', shortLabel: 'Focus', icon: Timer, group: 'Personal Development' },

  // Intelligence
  { path: '/analytics', label: 'Analytics', shortLabel: 'Analytics', icon: BarChart3, group: 'Intelligence' },
  { path: '/reports', label: 'Reports and Export', shortLabel: 'Reports', icon: FileBarChart2, group: 'Intelligence' },

  // System
  { path: '/backup', label: 'Backup and Restore', shortLabel: 'Backup', icon: HardDrive, group: 'System' },
  { path: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings, group: 'System' },
];

export const NAV_GROUPS: NavItem['group'][] = [
  'Main Workspace',
  'Financial Management',
  'Personal Development',
  'Intelligence',
  'System',
];

export const MOBILE_BOTTOM_NAV_PATHS = ['/overview', '/tasks', '/finance', '/calendar', '/habits'];

export { DownloadCloud };
