import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { Button, FieldLabel, Input, PageHeader } from '../../components/ui/Primitives';
import { useActiveDb, useSettings } from '../../hooks/useAppHooks';
import {
  buildReportData,
  exportReportCsv,
  exportReportExcel,
  exportReportJson,
  exportReportPdf,
  REPORT_CATALOG,
  type ReportId,
} from '../../services/reportService';
import { useUIStore } from '../../stores/uiStore';
import { addDaysToBusinessDate, getTodayBusinessDate } from '../../utilities/dates';

export const ReportsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const pushToast = useUIStore((s) => s.pushToast);

  const today = getTodayBusinessDate(settings.timezone);
  const [selectedReport, setSelectedReport] = useState<ReportId>('monthly_financial');
  const [startDate, setStartDate] = useState(() => addDaysToBusinessDate(today, -30));
  const [endDate, setEndDate] = useState(today);
  const [exporting, setExporting] = useState<string | null>(null);

  const accounts = useLiveQuery(() => db.accounts.toArray(), [db]) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), [db]) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), [db]) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), [db]) ?? [];
  const savingsGoals = useLiveQuery(() => db.savingsGoals.toArray(), [db]) ?? [];
  const savingsContributions = useLiveQuery(() => db.savingsContributions.toArray(), [db]) ?? [];
  const recurringTransactions = useLiveQuery(() => db.recurringTransactions.toArray(), [db]) ?? [];
  const projects = useLiveQuery(() => db.projects.toArray(), [db]) ?? [];
  const tasks = useLiveQuery(() => db.tasks.toArray(), [db]) ?? [];
  const habits = useLiveQuery(() => db.habits.toArray(), [db]) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), [db]) ?? [];
  const focusSessions = useLiveQuery(() => db.focusSessions.toArray(), [db]) ?? [];
  const jobApplications = useLiveQuery(() => db.jobApplications.toArray(), [db]) ?? [];

  const report = useMemo(
    () =>
      buildReportData(
        selectedReport,
        {
          settings,
          accounts,
          categories,
          transactions,
          budgets,
          savingsGoals,
          savingsContributions,
          recurringTransactions,
          projects,
          tasks,
          habits,
          habitLogs,
          focusSessions,
          jobApplications,
        },
        startDate,
        endDate
      ),
    [
      selectedReport,
      settings,
      accounts,
      categories,
      transactions,
      budgets,
      savingsGoals,
      savingsContributions,
      recurringTransactions,
      projects,
      tasks,
      habits,
      habitLogs,
      focusSessions,
      jobApplications,
      startDate,
      endDate,
    ]
  );

  const runExport = async (format: 'xlsx' | 'pdf' | 'csv' | 'json') => {
    setExporting(format);
    try {
      if (format === 'xlsx') await exportReportExcel(report, settings.currency);
      else if (format === 'pdf') await exportReportPdf(report, settings.currency);
      else if (format === 'csv') exportReportCsv(report);
      else exportReportJson(report);
      pushToast({
        title: `Exported ${format.toUpperCase()} report`,
        description: `${report.title} generated locally on your device.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Export Center"
        description="Generate all 14 financial, productivity, and career reports completely offline in XLSX, PDF, CSV, JSON, or Print."
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <Button size="sm" onClick={() => void runExport('xlsx')} disabled={!!exporting}>
              <FileSpreadsheet className="w-4 h-4" />
              {exporting === 'xlsx' ? 'Generating...' : 'Excel (.xlsx)'}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void runExport('pdf')} disabled={!!exporting}>
              <FileText className="w-4 h-4" />
              {exporting === 'pdf' ? 'Generating...' : 'PDF'}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void runExport('csv')} disabled={!!exporting}>
              <Download className="w-4 h-4" />
              CSV
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void runExport('json')} disabled={!!exporting}>
              JSON
            </Button>
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              Print
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Report Catalog Selector */}
        <div className="lg:col-span-4 space-y-4 no-print">
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-4 grid grid-cols-2 gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <FieldLabel>Start Date</FieldLabel>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>End Date</FieldLabel>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[560px] overflow-y-auto shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            {REPORT_CATALOG.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedReport(item.id)}
                className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                  selectedReport === item.id
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="text-sm font-semibold">{item.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {item.category} · {item.description}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Live Report Preview */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-5 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{report.title}</h2>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              Period: {report.dateRangeLabel} · Rows: {report.rows.length}
            </p>
          </div>

          {report.summary.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {report.summary.map((s) => (
                <div key={s.label} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-xs text-slate-500">{s.label}</div>
                  <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {s.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-[#151F33]/70 border-b border-slate-200 dark:border-slate-800">
                  {report.columns.map((col) => (
                    <th key={col} className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.rows.length === 0 ? (
                  <tr>
                    <td colSpan={report.columns.length} className="py-10 text-center text-slate-400">
                      No records found for this report and date range.
                    </td>
                  </tr>
                ) : (
                  report.rows.slice(0, 100).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      {row.map((cell, cIdx) => {
                        const isCurrency = report.currencyColumns?.includes(cIdx);
                        return (
                          <td
                            key={cIdx}
                            className={`py-2 px-3 whitespace-nowrap ${
                              isCurrency || typeof cell === 'number' ? 'font-mono tabular-nums' : ''
                            }`}
                          >
                            {isCurrency && typeof cell === 'number'
                              ? `${settings.currency} ${cell.toLocaleString('en-US', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}`
                              : String(cell)}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {report.rows.length > 100 && (
            <p className="text-xs text-slate-400">
              Showing first 100 rows in preview. Export XLSX, PDF, CSV, or JSON to include all {report.rows.length} rows.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
