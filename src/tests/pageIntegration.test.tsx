import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GlobalSearchModal } from '../components/layout/GlobalSearchModal';
import { getDatabase } from '../database/database';
import { seedDemoWorkspace } from '../database/seed/demoSeed';
import { AccountsPage } from '../features/accounts/AccountsPage';
import { AnalyticsPage } from '../features/analytics/AnalyticsPage';
import { JobApplicationsPage } from '../features/applications/JobApplicationsPage';
import { BackupPage } from '../features/backup/BackupPage';
import { BudgetsPage } from '../features/budgets/BudgetsPage';
import { CalendarPage } from '../features/calendar/CalendarPage';
import { ExecutiveOverviewPage } from '../features/dashboard/ExecutiveOverviewPage';
import { PocketFlowPage } from '../features/finance/PocketFlowPage';
import { FocusTimerPage } from '../features/focus/FocusTimerPage';
import { HabitsPage } from '../features/habits/HabitsPage';
import { NotesPage } from '../features/notes/NotesPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { RecurringBillsPage } from '../features/recurring/RecurringBillsPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { SavingsPage } from '../features/savings/SavingsPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TasksPage } from '../features/tasks/TasksPage';
import { TransactionsPage } from '../features/transactions/TransactionsPage';
import { useUIStore } from '../stores/uiStore';
import { useWorkspaceStore } from '../stores/workspaceStore';

beforeAll(async () => {
  const demoDb = getDatabase('demo');
  await seedDemoWorkspace(demoDb, true);
  useWorkspaceStore.getState().setWorkspace('demo');
});

afterEach(() => {
  cleanup();
  useUIStore.getState().setSearchOpen(false);
});

describe('DailyOS 2.0 Module UI Integration (All 18 Modules + Global Search)', () => {
  it('renders ExecutiveOverviewPage with financial KPIs, Habit Heatmap, Weekly Task chart, and Customize modal', async () => {
    render(
      <MemoryRouter>
        <ExecutiveOverviewPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Available Balance/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Habit Completion Heatmap/i)).toBeInTheDocument();
    expect(screen.getByText(/Weekly Task Completion/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Customize/i }));
    expect(screen.getByText(/Customize Executive Overview/i)).toBeInTheDocument();
  });

  it('renders PocketFlowPage, TransactionsPage (with Details modal), AccountsPage, BudgetsPage, SavingsPage, and RecurringBillsPage cleanly', async () => {
    // PocketFlow Hub
    render(<MemoryRouter><PocketFlowPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/PocketFlow/i)).toBeInTheDocument();
    });
    cleanup();

    // Transactions + Details Modal
    render(<MemoryRouter><TransactionsPage /></MemoryRouter>);
    const viewButtons = await screen.findAllByTitle(/View Details/i);
    expect(viewButtons.length).toBeGreaterThan(0);
    fireEvent.click(viewButtons[0]);
    expect(screen.getByText(/Transaction Details/i)).toBeInTheDocument();
    cleanup();

    // Accounts & Categories
    render(<MemoryRouter><AccountsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Financial Accounts & Categories/i)).toBeInTheDocument();
    });
    cleanup();

    // Budgets
    render(<MemoryRouter><BudgetsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Budget Management/i)).toBeInTheDocument();
    });
    cleanup();

    // Savings Goals + Archive toggle
    render(<MemoryRouter><SavingsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Savings Goals/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /View Archived/i })).toBeInTheDocument();
    cleanup();

    // Recurring Bills & Schedules (verifies zero Dexie SchemaError)
    render(<MemoryRouter><RecurringBillsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Recurring Bills & Schedules/i)).toBeInTheDocument();
    });
    const editButtons = await screen.findAllByTitle(/Edit schedule/i);
    expect(editButtons.length).toBeGreaterThan(0);
  });

  it('renders TasksPage and manages Recurring Task Schedules modal', async () => {
    render(
      <MemoryRouter>
        <TasksPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Recurring/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Recurring/i }));
    expect(screen.getAllByText(/Recurring Task Schedules/i).length).toBeGreaterThan(0);

    const titleInput = screen.getByPlaceholderText(/e\.g\. Weekly finance review/i);
    fireEvent.change(titleInput, { target: { value: 'Daily Standup Prep' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Schedule/i }));

    await waitFor(() => {
      expect(screen.getByText('Daily Standup Prep')).toBeInTheDocument();
    });
  });

  it('renders NotesPage, creates/selects a note, and toggles Distraction-Free Fullscreen', async () => {
    render(
      <MemoryRouter>
        <NotesPage />
      </MemoryRouter>
    );

    const newNoteBtn = await screen.findByRole('button', { name: /New Note/i });
    fireEvent.click(newNoteBtn);

    const fullscreenBtn = await screen.findByTitle(/Distraction-free fullscreen/i);
    fireEvent.click(fullscreenBtn);
    expect(screen.getByTitle(/Exit distraction-free mode/i)).toBeInTheDocument();
  });

  it('renders ProjectsPage, JobApplicationsPage (with Stage History), HabitsPage, and CalendarPage cleanly', async () => {
    // Projects
    render(<MemoryRouter><ProjectsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/My Projects/i)).toBeInTheDocument();
    });
    cleanup();

    // Job Applications + Stage History
    render(<MemoryRouter><JobApplicationsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Job Applications/i)).toBeInTheDocument();
    });
    const historyBtns = await screen.findAllByTitle(/Status history/i);
    expect(historyBtns.length).toBeGreaterThan(0);
    fireEvent.click(historyBtns[0]);
    expect(screen.getByText(/Stage History —/i)).toBeInTheDocument();
    cleanup();

    // Habits + Edit action
    render(<MemoryRouter><HabitsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Habit Tracker/i)).toBeInTheDocument();
    });
    const editHabitBtns = await screen.findAllByRole('button', { name: /^Edit /i });
    expect(editHabitBtns.length).toBeGreaterThan(0);
    cleanup();

    // Unified Calendar + Habit Schedules filter
    render(<MemoryRouter><CalendarPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Unified Calendar/i)).toBeInTheDocument();
    });
    const habitChip = screen.getByRole('button', { name: /Habit Schedules/i });
    expect(habitChip).toBeInTheDocument();
    fireEvent.click(habitChip);
  });

  it('renders FocusTimerPage cleanly without Dexie SchemaError and persists running timer state to IndexedDB', async () => {
    render(
      <MemoryRouter>
        <FocusTimerPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Focus Timer/i)).toBeInTheDocument();
    });
    const startBtn = await screen.findByRole('button', { name: /Start Focus/i });
    fireEvent.click(startBtn);

    await waitFor(async () => {
      const state = await getDatabase('demo').activeTimers.get('primary');
      expect(state?.status).toBe('running');
    });

    const pauseBtn = await screen.findByRole('button', { name: /Pause/i });
    fireEvent.click(pauseBtn);
  });

  it('renders AnalyticsPage, ReportsPage, BackupPage, SettingsPage, and GlobalSearchModal cleanly', async () => {
    // Analytics
    render(<MemoryRouter><AnalyticsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Daily Spending Trend/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Weekly Task Productivity/i)).toBeInTheDocument();
    cleanup();

    // Reports
    render(<MemoryRouter><ReportsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Reports & Export Center/i)).toBeInTheDocument();
    });
    cleanup();

    // Backup & Restore
    render(<MemoryRouter><BackupPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/Backup & Restore/i)).toBeInTheDocument();
    });
    cleanup();

    // Settings
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    await waitFor(() => {
      expect(screen.getByText(/About DailyOS 2\.0/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Y & B Technology/i)).toBeInTheDocument();
    expect(screen.getByText(/Focus Duration \(Minutes\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enable Browser Alerts|Disable Browser Alerts/i })).toBeInTheDocument();
    cleanup();

    // Global Search & Command Palette
    useUIStore.getState().setSearchOpen(true);
    render(<MemoryRouter><GlobalSearchModal /></MemoryRouter>);
    const input = await screen.findByPlaceholderText(/Search transactions, tasks, notes/i);
    fireEvent.change(input, { target: { value: 'GCash' } });
    await waitFor(() => {
      expect(screen.getByText('Accounts')).toBeInTheDocument();
    });
  });
});
