import type {
  AppSettings,
  Budget,
  FinancialAccount,
  FinancialCategory,
  FocusSession,
  Habit,
  HabitLog,
  JobApplication,
  Project,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  Task,
  Transaction,
} from '../types/database';
import { formatMoney, fromMinorUnits } from '../utilities/currency';
import { getTodayBusinessDate, isDateWithinRange } from '../utilities/dates';
import { sanitizeSpreadsheetCell } from '../utilities/validation';
import { buildCategoryBreakdown } from './analyticsService';
import { calculateBudgetStatus, calculateSavingsGoalProgress } from './budgetSavingsRecurringService';
import { calculateAllAccountBalances } from './financeService';
import { calculateHabitStats, calculateProjectStats } from './productivityService';

export type ReportId =
  | 'daily_expense'
  | 'weekly_expense'
  | 'monthly_financial'
  | 'annual_financial'
  | 'category_expense'
  | 'account_balance'
  | 'budget_performance'
  | 'savings_goal'
  | 'recurring_bill'
  | 'project_expense'
  | 'task_productivity'
  | 'habit_performance'
  | 'focus_session'
  | 'job_application';

export interface ReportDefinition {
  id: ReportId;
  title: string;
  category: 'Financial' | 'Productivity' | 'Career';
  description: string;
}

export const REPORT_CATALOG: ReportDefinition[] = [
  { id: 'daily_expense', title: 'Daily Expense Report', category: 'Financial', description: 'Itemized expenses for the selected day or window.' },
  { id: 'weekly_expense', title: 'Weekly Expense Report', category: 'Financial', description: 'Expense ledger and daily average across the selected week.' },
  { id: 'monthly_financial', title: 'Monthly Financial Statement', category: 'Financial', description: 'Income, expenses, transfers, and net cash flow statement.' },
  { id: 'annual_financial', title: 'Annual Financial Summary', category: 'Financial', description: 'Full-year financial inflows, outflows, and net savings.' },
  { id: 'category_expense', title: 'Category Expense Report', category: 'Financial', description: 'Spending distribution grouped by expense category.' },
  { id: 'account_balance', title: 'Account Balance Report', category: 'Financial', description: 'Opening balances, inflows, outflows, and current balances.' },
  { id: 'budget_performance', title: 'Budget Performance Report', category: 'Financial', description: 'Allocated vs spent, utilization percent, and remaining funds.' },
  { id: 'savings_goal', title: 'Savings Goal Report', category: 'Financial', description: 'Target amounts, saved totals, completion rate, and deadlines.' },
  { id: 'recurring_bill', title: 'Recurring Bill Report', category: 'Financial', description: 'Active recurring obligations, frequencies, and next due dates.' },
  { id: 'project_expense', title: 'Project Expense Report', category: 'Financial', description: 'Estimated budgets, contract values, and actual project spend.' },
  { id: 'task_productivity', title: 'Task Productivity Report', category: 'Productivity', description: 'Task statuses, priorities, due dates, and completion timestamps.' },
  { id: 'habit_performance', title: 'Habit Performance Report', category: 'Productivity', description: 'Current streaks, longest streaks, and 7-day / 30-day rates.' },
  { id: 'focus_session', title: 'Focus Session Report', category: 'Productivity', description: 'Completed Pomodoro focus sessions and total minutes logged.' },
  { id: 'job_application', title: 'Job Application Report', category: 'Career', description: 'Pipeline stages, sources, expected salaries, and interview dates.' },
];

export interface GeneratedReportTable {
  id: ReportId;
  title: string;
  dateRangeLabel: string;
  generatedAt: string;
  summary: Array<{ label: string; value: string }>;
  columns: string[];
  rows: Array<Array<string | number>>;
  currencyColumns?: number[]; // 0-indexed column indices formatted as currency in Excel
}

export interface ReportDataset {
  settings: AppSettings;
  accounts: FinancialAccount[];
  categories: FinancialCategory[];
  transactions: Transaction[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  savingsContributions: SavingsContribution[];
  recurringTransactions: RecurringTransaction[];
  projects: Project[];
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  focusSessions: FocusSession[];
  jobApplications: JobApplication[];
}

export function buildReportData(
  reportId: ReportId,
  dataset: ReportDataset,
  startDate: string,
  endDate: string
): GeneratedReportTable {
  const { settings } = dataset;
  const currency = settings.currency;
  const locale = settings.locale;
  const fmt = (minor: number) => formatMoney(minor, currency, locale, { asciiPrefix: true });
  const generatedAt = new Date().toISOString();
  const dateRangeLabel = `${startDate} to ${endDate}`;
  const accMap = new Map(dataset.accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(dataset.categories.map((c) => [c.id, c.name]));

  const inRangeTx = dataset.transactions
    .filter((t) => t.status === 'posted' && isDateWithinRange(t.transactionDate, startDate, endDate))
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));

  switch (reportId) {
    case 'daily_expense':
    case 'weekly_expense': {
      const expenses = inRangeTx.filter((t) => t.type === 'expense');
      const total = expenses.reduce((s, t) => s + t.amountMinor, 0);
      return {
        id: reportId,
        title: reportId === 'daily_expense' ? 'Daily Expense Report' : 'Weekly Expense Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Expenses', value: fmt(total) },
          { label: 'Expense Count', value: String(expenses.length) },
          { label: 'Average Expense', value: expenses.length ? fmt(Math.round(total / expenses.length)) : fmt(0) },
        ],
        columns: ['Date', 'Description', 'Merchant', 'Category', 'Account', 'Amount'],
        rows: expenses.map((t) => [
          t.transactionDate,
          t.description,
          t.merchant || '—',
          catMap.get(t.categoryId || '') || 'Uncategorized',
          accMap.get(t.accountId) || 'Unknown',
          fromMinorUnits(t.amountMinor, currency),
        ]),
        currencyColumns: [5],
      };
    }

    case 'monthly_financial':
    case 'annual_financial': {
      const income = inRangeTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amountMinor, 0);
      const expense = inRangeTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amountMinor, 0);
      const net = income - expense;
      const rate = income === 0 ? 'N/A' : `${((net / income) * 100).toFixed(1)}%`;
      return {
        id: reportId,
        title: reportId === 'monthly_financial' ? 'Monthly Financial Statement' : 'Annual Financial Summary',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Income', value: fmt(income) },
          { label: 'Total Expenses', value: fmt(expense) },
          { label: 'Net Savings', value: fmt(net) },
          { label: 'Savings Rate', value: rate },
        ],
        columns: ['Date', 'Type', 'Description', 'Category', 'Account', 'Amount'],
        rows: inRangeTx.map((t) => [
          t.transactionDate,
          t.type.toUpperCase(),
          t.description,
          t.type === 'transfer' ? 'Transfer' : catMap.get(t.categoryId || '') || 'Uncategorized',
          accMap.get(t.accountId) || 'Unknown',
          fromMinorUnits(t.type === 'expense' ? -t.amountMinor : t.amountMinor, currency),
        ]),
        currencyColumns: [5],
      };
    }

    case 'category_expense': {
      const breakdown = buildCategoryBreakdown(dataset.transactions, dataset.categories, startDate, endDate, 'expense');
      const total = breakdown.reduce((s, b) => s + b.amountMinor, 0);
      return {
        id: reportId,
        title: 'Category Expense Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Categorized Spend', value: fmt(total) },
          { label: 'Active Categories', value: String(breakdown.length) },
          { label: 'Top Category', value: breakdown[0]?.name || 'None' },
        ],
        columns: ['Category', 'Transactions', 'Share (%)', 'Total Amount'],
        rows: breakdown.map((b) => [b.name, b.count, `${b.percent}%`, fromMinorUnits(b.amountMinor, currency)]),
        currencyColumns: [3],
      };
    }

    case 'account_balance': {
      const balances = calculateAllAccountBalances(dataset.accounts, dataset.transactions);
      const available = balances
        .filter((a) => !a.archived && a.includeInAvailableBalance)
        .reduce((s, a) => s + a.currentBalanceMinor, 0);
      const netWorth = balances.reduce((s, a) => s + a.currentBalanceMinor, 0);
      return {
        id: reportId,
        title: 'Account Balance Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Available Balance', value: fmt(available) },
          { label: 'Total Net Worth', value: fmt(netWorth) },
          { label: 'Tracked Accounts', value: String(balances.length) },
        ],
        columns: ['Account', 'Type', 'Opening Balance', 'Income', 'Expenses', 'Current Balance', 'Status'],
        rows: balances.map((a) => [
          a.name,
          a.type,
          fromMinorUnits(a.openingBalanceMinor, currency),
          fromMinorUnits(a.postedIncomeMinor, currency),
          fromMinorUnits(a.postedExpenseMinor, currency),
          fromMinorUnits(a.currentBalanceMinor, currency),
          a.archived ? 'Archived' : 'Active',
        ]),
        currencyColumns: [2, 3, 4, 5],
      };
    }

    case 'budget_performance': {
      const refDate = endDate || getTodayBusinessDate(settings.timezone);
      const statuses = dataset.budgets.map((b) => calculateBudgetStatus(b, dataset.transactions, settings, refDate));
      return {
        id: reportId,
        title: 'Budget Performance Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Active Budgets', value: String(statuses.filter((s) => s.budget.active).length) },
          { label: 'Exceeded Budgets', value: String(statuses.filter((s) => s.percentUsed >= 100).length) },
        ],
        columns: ['Budget Name', 'Period', 'Allocated', 'Spent', 'Remaining', 'Used (%)', 'Status'],
        rows: statuses.map((s) => [
          s.budget.name,
          s.budget.period,
          fromMinorUnits(s.allocatedMinor, currency),
          fromMinorUnits(s.spentMinor, currency),
          fromMinorUnits(s.remainingMinor, currency),
          `${s.percentUsed}%`,
          s.health.toUpperCase(),
        ]),
        currencyColumns: [2, 3, 4],
      };
    }

    case 'savings_goal': {
      const goals = dataset.savingsGoals.map((g) => calculateSavingsGoalProgress(g, dataset.savingsContributions));
      const totalSaved = goals.reduce((s, g) => s + g.savedMinor, 0);
      const totalTarget = goals.reduce((s, g) => s + g.goal.targetAmountMinor, 0);
      return {
        id: reportId,
        title: 'Savings Goal Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Saved', value: fmt(totalSaved) },
          { label: 'Total Target', value: fmt(totalTarget) },
          { label: 'Goals Tracked', value: String(goals.length) },
        ],
        columns: ['Goal Name', 'Target Date', 'Target Amount', 'Saved Amount', 'Remaining', 'Progress (%)', 'Status'],
        rows: goals.map((g) => [
          g.goal.name,
          g.goal.targetDate || 'No deadline',
          fromMinorUnits(g.goal.targetAmountMinor, currency),
          fromMinorUnits(g.savedMinor, currency),
          fromMinorUnits(g.remainingMinor, currency),
          `${g.percentComplete}%`,
          g.goal.status,
        ]),
        currencyColumns: [2, 3, 4],
      };
    }

    case 'recurring_bill': {
      const totalMonthlyEq = dataset.recurringTransactions
        .filter((r) => r.status === 'active' && r.type === 'expense')
        .reduce((s, r) => s + r.amountMinor, 0);
      return {
        id: reportId,
        title: 'Recurring Bill Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Active Schedules', value: String(dataset.recurringTransactions.filter((r) => r.status === 'active').length) },
          { label: 'Active Expense Obligations', value: fmt(totalMonthlyEq) },
        ],
        columns: ['Name', 'Type', 'Frequency', 'Next Due Date', 'Account', 'Amount', 'Status'],
        rows: dataset.recurringTransactions.map((r) => [
          r.name,
          r.type,
          r.frequency,
          r.nextDueDate,
          accMap.get(r.accountId) || 'Unknown',
          fromMinorUnits(r.amountMinor, currency),
          r.status,
        ]),
        currencyColumns: [5],
      };
    }

    case 'project_expense': {
      const stats = dataset.projects.map((p) => ({
        project: p,
        stats: calculateProjectStats(p, dataset.tasks, dataset.transactions),
      }));
      const totalSpent = stats.reduce((s, item) => s + item.stats.actualExpensesMinor, 0);
      return {
        id: reportId,
        title: 'Project Expense Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Projects', value: String(stats.length) },
          { label: 'Total Actual Expenses', value: fmt(totalSpent) },
        ],
        columns: ['Project', 'Client', 'Status', 'Progress (%)', 'Est. Budget', 'Actual Spend', 'Contract Value'],
        rows: stats.map(({ project, stats: st }) => [
          project.name,
          project.clientName || 'Personal',
          project.status,
          `${st.progressPercent}%`,
          fromMinorUnits(project.estimatedBudgetMinor, currency),
          fromMinorUnits(st.actualExpensesMinor, currency),
          fromMinorUnits(project.contractValueMinor, currency),
        ]),
        currencyColumns: [4, 5, 6],
      };
    }

    case 'task_productivity': {
      const completed = dataset.tasks.filter((t) => t.status === 'completed').length;
      const open = dataset.tasks.filter((t) => !['completed', 'cancelled'].includes(t.status)).length;
      return {
        id: reportId,
        title: 'Task Productivity Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Tasks', value: String(dataset.tasks.length) },
          { label: 'Completed Tasks', value: String(completed) },
          { label: 'Open Tasks', value: String(open) },
        ],
        columns: ['Title', 'Priority', 'Status', 'Due Date', 'Completed Date'],
        rows: dataset.tasks.map((t) => [
          t.title,
          t.priority,
          t.status,
          t.dueDate || '—',
          t.completedAt ? t.completedAt.slice(0, 10) : '—',
        ]),
      };
    }

    case 'habit_performance': {
      const rows = dataset.habits.map((h) => {
        const st = calculateHabitStats(h, dataset.habitLogs);
        return [
          h.name,
          h.frequency,
          `${h.dailyTarget} ${h.unit}`,
          st.currentStreak,
          st.longestStreak,
          `${st.weeklyCompletionRate}%`,
          `${st.monthlyCompletionRate}%`,
        ];
      });
      return {
        id: reportId,
        title: 'Habit Performance Report',
        dateRangeLabel,
        generatedAt,
        summary: [{ label: 'Tracked Habits', value: String(dataset.habits.length) }],
        columns: ['Habit', 'Frequency', 'Target', 'Current Streak', 'Longest Streak', '7-Day Rate', '30-Day Rate'],
        rows,
      };
    }

    case 'focus_session': {
      const filtered = dataset.focusSessions.filter(
        (f) => f.completed && isDateWithinRange(f.businessDate, startDate, endDate)
      );
      const totalMins = filtered.reduce((s, f) => s + f.actualMinutes, 0);
      return {
        id: reportId,
        title: 'Focus Session Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Completed Sessions', value: String(filtered.length) },
          { label: 'Total Focus Minutes', value: `${totalMins} mins` },
        ],
        columns: ['Date', 'Mode', 'Task', 'Planned (min)', 'Actual (min)'],
        rows: filtered.map((f) => [
          f.businessDate,
          f.mode,
          f.taskTitle || 'General Focus',
          f.plannedMinutes,
          f.actualMinutes,
        ]),
      };
    }

    case 'job_application': {
      return {
        id: reportId,
        title: 'Job Application Report',
        dateRangeLabel,
        generatedAt,
        summary: [
          { label: 'Total Records', value: String(dataset.jobApplications.length) },
          { label: 'Submitted', value: String(dataset.jobApplications.filter((j) => j.status !== 'saved').length) },
        ],
        columns: ['Company', 'Role', 'Source', 'Arrangement', 'Status', 'Applied Date', 'Interview Date', 'Expected Salary'],
        rows: dataset.jobApplications.map((j) => [
          j.company,
          j.jobTitle,
          j.source,
          j.workArrangement,
          j.status,
          j.applicationDate || '—',
          j.interviewDate || '—',
          j.expectedSalaryMinor ? fromMinorUnits(j.expectedSalaryMinor, j.currency) : 0,
        ]),
        currencyColumns: [7],
      };
    }
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates RFC 4180 compliant UTF-8 CSV with Excel formula injection protection.
 */
export function buildSafeCsvString(report: GeneratedReportTable): string {
  const escapeCsv = (val: string | number) => {
    const safe = sanitizeSpreadsheetCell(val);
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };
  const header = report.columns.map(escapeCsv).join(',');
  const body = report.rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  return `\uFEFF${header}\r\n${body}`;
}

export function exportReportCsv(report: GeneratedReportTable): void {
  const csv = buildSafeCsvString(report);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, `dailyos-${report.id}-${report.generatedAt.slice(0, 10)}.csv`);
}

export function exportReportJson(report: GeneratedReportTable): void {
  const json = JSON.stringify(report, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `dailyos-${report.id}-${report.generatedAt.slice(0, 10)}.json`);
}

/**
 * Lazy-loaded ExcelJS workbook generator with Summary and Detail worksheets,
 * bold styled headers, currency formatting, totals, and auto-filters.
 */
export async function exportReportExcel(report: GeneratedReportTable, currency = 'PHP'): Promise<void> {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DailyOS 2.0 — Y & B Technology';
  wb.created = new Date();

  // Summary Worksheet
  const summarySheet = wb.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Value', key: 'value', width: 30 },
  ];
  summarySheet.addRow({ metric: 'Application', value: 'DailyOS 2.0 (Y & B Technology)' });
  summarySheet.addRow({ metric: 'Report Title', value: report.title });
  summarySheet.addRow({ metric: 'Date Range', value: report.dateRangeLabel });
  summarySheet.addRow({ metric: 'Generated At', value: report.generatedAt });
  summarySheet.addRow({ metric: '', value: '' });
  for (const s of report.summary) {
    summarySheet.addRow({ metric: s.label, value: s.value });
  }
  summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };

  // Detailed Worksheet
  const detailSheet = wb.addWorksheet('Details');
  detailSheet.columns = report.columns.map((col, idx) => ({
    header: col,
    key: `c_${idx}`,
    width: Math.max(16, Math.min(38, col.length + 10)),
  }));

  const headerRow = detailSheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };

  const currSet = new Set(report.currencyColumns ?? []);
  report.rows.forEach((row) => {
    const safeRow = row.map((cell) => (typeof cell === 'number' ? cell : sanitizeSpreadsheetCell(cell)));
    const added = detailSheet.addRow(safeRow);
    currSet.forEach((colIdx) => {
      const cell = added.getCell(colIdx + 1);
      if (typeof cell.value === 'number') {
        cell.numFmt = `"${currency} "#,##0.00;-"${currency} "#,##0.00`;
      }
    });
  });

  // Add totals row for numeric currency columns
  if (report.rows.length > 0 && currSet.size > 0) {
    const totalsRowData = report.columns.map((_, idx) => {
      if (idx === 0) return 'TOTAL';
      if (currSet.has(idx)) {
        return report.rows.reduce((sum, r) => sum + (typeof r[idx] === 'number' ? (r[idx] as number) : 0), 0);
      }
      return '';
    });
    const totalRow = detailSheet.addRow(totalsRowData);
    totalRow.font = { bold: true };
    currSet.forEach((colIdx) => {
      const cell = totalRow.getCell(colIdx + 1);
      cell.numFmt = `"${currency} "#,##0.00;-"${currency} "#,##0.00`;
    });
  }

  detailSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, report.rows.length + 1), column: report.columns.length },
  };

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `dailyos-${report.id}-${report.generatedAt.slice(0, 10)}.xlsx`);
}

/**
 * Lazy-loaded jsPDF + AutoTable report generator with DailyOS branding,
 * ASCII currency prefix compatibility, summary metrics, and page numbers.
 */
export async function exportReportPdf(report: GeneratedReportTable, currency = 'PHP'): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTableModule = await import('jspdf-autotable');
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({ orientation: report.columns.length > 6 ? 'landscape' : 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header brand bar
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('DailyOS 2.0', 14, 12);
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text('Y & B Technology  |  Personal Productivity & Financial Intelligence', 14, 18);

  // Report Title & Metadata
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(15);
  doc.text(report.title, 14, 34);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Period: ${report.dateRangeLabel}   |   Generated: ${report.generatedAt.slice(0, 19).replace('T', ' ')}`, 14, 40);

  // Summary block
  let yPos = 48;
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  report.summary.forEach((item, idx) => {
    const x = 14 + (idx % 3) * 65;
    if (idx > 0 && idx % 3 === 0) yPos += 12;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(item.label, x, yPos);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(item.value.replace(/₱/g, 'PHP '), x, yPos + 5);
  });

  const currSet = new Set(report.currencyColumns ?? []);
  const tableRows = report.rows.map((row) =>
    row.map((val, idx) => {
      if (currSet.has(idx) && typeof val === 'number') {
        return `${currency} ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      return String(val).replace(/₱/g, 'PHP ');
    })
  );

  autoTable(doc, {
    startY: yPos + 14,
    head: [report.columns],
    body: tableRows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount} — Generated locally offline by DailyOS`,
        14,
        doc.internal.pageSize.getHeight() - 8
      );
    },
  });

  doc.save(`dailyos-${report.id}-${report.generatedAt.slice(0, 10)}.pdf`);
}
