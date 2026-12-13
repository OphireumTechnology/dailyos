import React, { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CheckCircle2, Download, HardDrive, ShieldCheck, Upload } from 'lucide-react';
import { Button, PageHeader } from '../../components/ui/Primitives';
import { useActiveDb, useSettings } from '../../hooks/useAppHooks';
import {
  exportDatabaseBackup,
  restoreDatabaseBackup,
  triggerBackupDownload,
  validateBackupJson,
  type BackupValidationReport,
} from '../../services/backupService';
import { useUIStore } from '../../stores/uiStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';

export const BackupPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const workspace = useWorkspaceStore((s) => s.workspace);
  const pushToast = useUIStore((s) => s.pushToast);

  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState<BackupValidationReport | null>(null);
  const [crossConfirm, setCrossConfirm] = useState(false);

  const liveCounts = useLiveQuery(async () => {
    const [accounts, transactions, budgets, tasks, notes, projects, applications, habits, focus] =
      await Promise.all([
        db.accounts.count(),
        db.transactions.count(),
        db.budgets.count(),
        db.tasks.count(),
        db.notes.count(),
        db.projects.count(),
        db.jobApplications.count(),
        db.habits.count(),
        db.focusSessions.count(),
      ]);
    return { accounts, transactions, budgets, tasks, notes, projects, applications, habits, focus };
  }, [db]);

  const handleExport = async () => {
    setBusy(true);
    try {
      const payload = await exportDatabaseBackup(db, workspace);
      triggerBackupDownload(payload);
      pushToast({
        title: 'Backup downloaded',
        description: `Exported ${Object.values(payload.recordCounts).reduce((a, b) => a + b, 0)} records from ${workspace} workspace.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Backup export failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCrossConfirm(false);
    const text = await file.text();
    const report = validateBackupJson(text, workspace);
    setValidation(report);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!validation?.valid || !validation.payload) return;
    setBusy(true);
    try {
      const { verifiedCounts } = await restoreDatabaseBackup(db, validation.payload);
      pushToast({
        title: 'Database restored atomically',
        description: `Verified ${verifiedCounts.transactions} transactions, ${verifiedCounts.tasks} tasks, and ${verifiedCounts.notes} notes.`,
        variant: 'success',
      });
      setValidation(null);
      setCrossConfirm(false);
    } catch (err) {
      pushToast({
        title: 'Restoration aborted — previous data preserved',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup & Restore"
        description={`Active workspace: ${workspace}. Browser IndexedDB storage is device-specific — export JSON backups regularly.`}
      />

      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-5 flex items-start gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
        <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1">
          <p className="font-semibold text-slate-900 dark:text-white">
            Device-Local Privacy Notice
          </p>
          <p className="text-xs leading-relaxed">
            DailyOS never uploads your personal financial or productivity records to any server. Because browser IndexedDB storage lives only on this device and browser profile, clearing site data or switching devices requires a JSON backup file.
          </p>
          <p className="text-xs font-mono text-slate-500">
            Last exported backup: {settings.lastBackupAt ? settings.lastBackupAt.replace('T', ' ').slice(0, 19) : 'Never exported'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Export Card */}
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-6 flex flex-col justify-between space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <HardDrive className="w-5 h-5 text-[#2563EB]" />
              <span>Export Complete Snapshot</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Reads all 25 IndexedDB tables in a single consistent transaction with schema version and record count checksums.
            </p>
            {liveCounts && (
              <div className="mt-4 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                {Object.entries(liveCounts).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-slate-100 dark:border-slate-800 p-2.5">
                    <div className="text-slate-400 capitalize font-sans">{k}</div>
                    <div className="font-bold text-slate-900 dark:text-white mt-0.5">{v}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <Button onClick={() => void handleExport()} disabled={busy} className="w-full">
            <Download className="w-4 h-4" />
            {busy ? 'Generating Snapshot...' : `Download ${workspace.toUpperCase()} JSON Backup`}
          </Button>
        </div>

        {/* Restore Card */}
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Upload className="w-5 h-5 text-[#10B981]" />
            <span>Validate &amp; Restore Backup</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a DailyOS JSON backup file. Every record and foreign-key relationship is validated before touching your current database.
          </p>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Upload className="w-4 h-4" />
              Select Backup File (.json)
            </Button>
            <Button variant="ghost" onClick={() => void handleExport()} disabled={busy}>
              Backup Current Data First
            </Button>
          </div>

          {validation && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              {!validation.valid ? (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-700 dark:text-red-300 space-y-1">
                  <div className="font-semibold">Validation Failed — Existing Data Untouched</div>
                  {validation.errors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      Valid DailyOS Backup (Schema v{validation.payload?.schemaVersion})
                    </div>
                    <p className="mt-1">
                      Source workspace: <strong>{validation.payload?.workspace}</strong> · Exported:{' '}
                      {validation.payload?.exportedAt.slice(0, 19).replace('T', ' ')} · Total records:{' '}
                      <strong className="font-mono">{validation.totalRecords}</strong>
                    </p>
                  </div>

                  {validation.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                      {validation.warnings.map((w, i) => (
                        <div key={i} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Restoring will atomically replace all records in your active <strong>{workspace}</strong> workspace.
                  </p>

                  {validation.isCrossWorkspace && (
                    <label className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={crossConfirm}
                        onChange={(e) => setCrossConfirm(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        I confirm I want to restore a <strong>{validation.payload?.workspace}</strong> backup into my{' '}
                        <strong>{workspace}</strong> workspace.
                      </span>
                    </label>
                  )}

                  <div className="flex gap-2">
                    <Button
                      variant="danger"
                      disabled={busy || (validation.isCrossWorkspace && !crossConfirm)}
                      onClick={() => void handleConfirmRestore()}
                    >
                      {busy ? 'Restoring...' : 'Confirm Atomic Restore'}
                    </Button>
                    <Button variant="secondary" onClick={() => setValidation(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
