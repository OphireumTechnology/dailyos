import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Bell, Database, RefreshCw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  FieldLabel,
  Input,
  PageHeader,
  PWAInstallButton,
  Select,
} from '../../components/ui/Primitives';
import { getDatabase } from '../../database/database';
import { seedDemoWorkspace } from '../../database/seed/demoSeed';
import { useActiveDb, useOnlineStatus, useProfile, useSettings } from '../../hooks/useAppHooks';
import { APP_VERSION, resetWorkspaceDatabase } from '../../services/backupService';
import { useUIStore } from '../../stores/uiStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import type { AccentColor, TaskPriority, TaskViewMode, ThemeMode } from '../../types/database';
import { formatInputAmount, SUPPORTED_CURRENCIES, toMinorUnits } from '../../utilities/currency';
import { getInitials } from '../../utilities/identifiers';

export const SettingsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const profile = useProfile();
  const isOnline = useOnlineStatus();
  const workspace = useWorkspaceStore((s) => s.workspace);
  const pushToast = useUIStore((s) => s.pushToast);

  const accounts = useLiveQuery(() => db.accounts.filter((a) => !a.archived).toArray(), [db]) ?? [];
  const expenseCategories = useLiveQuery(() => db.categories.filter((c) => c.kind === 'expense' && !c.archived).toArray(), [db]) ?? [];

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [initials, setInitials] = useState(profile?.initials || '');
  const [dailyBudgetStr, setDailyBudgetStr] = useState(() => formatInputAmount(settings.dailyBudgetMinor, settings.currency));
  const [monthlyBudgetStr, setMonthlyBudgetStr] = useState(() => formatInputAmount(settings.monthlyBudgetMinor, settings.currency));
  const [storageInfo, setStorageInfo] = useState<{ usageMb: string; quotaMb: string; persisted?: boolean } | null>(null);
  const [resetPersonalOpen, setResetPersonalOpen] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setInitials(profile.initials);
    }
  }, [profile?.displayName, profile?.initials]);

  useEffect(() => {
    setDailyBudgetStr(formatInputAmount(settings.dailyBudgetMinor, settings.currency));
    setMonthlyBudgetStr(formatInputAmount(settings.monthlyBudgetMinor, settings.currency));
  }, [settings.dailyBudgetMinor, settings.monthlyBudgetMinor, settings.currency]);

  useEffect(() => {
    const loadEstimate = async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        const persisted = await navigator.storage?.persisted?.();
        if (est) {
          setStorageInfo({
            usageMb: ((est.usage ?? 0) / (1024 * 1024)).toFixed(2),
            quotaMb: ((est.quota ?? 0) / (1024 * 1024)).toFixed(0),
            persisted,
          });
        }
      } catch {
        // Not supported in this browser context
      }
    };
    void loadEstimate();
  }, []);

  const updateSettings = async (patch: Partial<typeof settings>) => {
    await db.settings.update('primary', { ...patch, updatedAt: new Date().toISOString() });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim() || 'User';
    await db.profiles.update('primary', {
      displayName: cleanName,
      initials: (initials.trim() || getInitials(cleanName)).toUpperCase().slice(0, 3),
      updatedAt: new Date().toISOString(),
    });
    pushToast({ title: 'Profile saved', variant: 'success' });
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      pushToast({
        title: 'Avatar image too large',
        description: 'Please choose an image smaller than 512 KB for local browser storage.',
        variant: 'warning',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        await db.profiles.update('primary', {
          avatarDataUrl: dataUrl,
          updatedAt: new Date().toISOString(),
        });
        pushToast({ title: 'Local profile avatar updated', variant: 'success' });
      }
    };
    reader.readAsDataURL(file);
    if (avatarInputRef.current) avatarInputRef.current.value = '';
  };

  const toggleBrowserNotifications = async (enabled: boolean) => {
    if (!enabled) {
      await updateSettings({ browserNotificationsEnabled: false });
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast({ title: 'Browser notifications not supported here', variant: 'info' });
      return;
    }
    const permission =
      window.Notification.permission === 'granted'
        ? 'granted'
        : await window.Notification.requestPermission();
    if (permission === 'granted') {
      await updateSettings({ browserNotificationsEnabled: true });
      pushToast({ title: 'Local browser notifications enabled', variant: 'success' });
    } else {
      await updateSettings({ browserNotificationsEnabled: false });
      pushToast({ title: 'Browser notification permission declined', variant: 'info' });
    }
  };

  const handleSaveFinanceDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings({
        dailyBudgetMinor: toMinorUnits(dailyBudgetStr || '0', settings.currency),
        monthlyBudgetMinor: toMinorUnits(monthlyBudgetStr || '0', settings.currency),
      });
      pushToast({ title: 'Financial targets updated', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Invalid budget value',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  const requestPersistentStorage = async () => {
    try {
      const granted = await navigator.storage?.persist?.();
      setStorageInfo((prev) => (prev ? { ...prev, persisted: granted } : prev));
      pushToast({
        title: granted ? 'Persistent browser storage granted' : 'Browser declined persistence request',
        variant: granted ? 'success' : 'info',
      });
    } catch {
      pushToast({ title: 'Persistent storage API unavailable', variant: 'info' });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Settings"
        description="Configure your profile, regional formats, appearance, productivity defaults, and local data storage."
        actions={<PWAInstallButton />}
      />

      {/* Profile */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Profile</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#0F172A] dark:bg-[#2563EB] text-white text-sm font-semibold flex items-center justify-center overflow-hidden shrink-0">
            {profile?.avatarDataUrl ? (
              <img src={profile.avatarDataUrl} alt={displayName || 'Avatar'} className="w-full h-full object-cover" />
            ) : (
              initials || 'DO'
            )}
          </div>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarUpload}
            className="hidden"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => avatarInputRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" />
              Upload Local Avatar
            </Button>
            {profile?.avatarDataUrl && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await db.profiles.update('primary', {
                    avatarDataUrl: undefined,
                    updatedAt: new Date().toISOString(),
                  });
                  pushToast({ title: 'Avatar removed', variant: 'info' });
                }}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel>Display Name</FieldLabel>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div>
            <FieldLabel>Profile Initials</FieldLabel>
            <Input value={initials} maxLength={3} onChange={(e) => setInitials(e.target.value.toUpperCase())} />
          </div>
        </div>
        <Button size="sm" type="submit">Save Profile</Button>
      </form>

      {/* Appearance */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Appearance</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <FieldLabel>Theme Mode</FieldLabel>
            <Select
              value={settings.theme}
              onChange={(e) => void updateSettings({ theme: e.target.value as ThemeMode })}
            >
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
              <option value="system">System Default</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Accent Color</FieldLabel>
            <Select
              value={settings.accentColor}
              onChange={(e) => void updateSettings({ accentColor: e.target.value as AccentColor })}
            >
              <option value="blue">Primary Blue</option>
              <option value="indigo">Secondary Indigo</option>
              <option value="violet">Accent Violet</option>
              <option value="emerald">Success Emerald</option>
              <option value="cyan">Information Cyan</option>
            </Select>
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={settings.compactMode}
                onChange={(e) => void updateSettings({ compactMode: e.target.checked })}
              />
              <span>Compact UI Density</span>
            </label>
          </div>
        </div>
      </section>

      {/* Regional & Currency */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Regional &amp; Financial Calendar</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <FieldLabel>Currency</FieldLabel>
            <Select
              value={settings.currency}
              onChange={(e) => {
                const code = e.target.value;
                const meta = SUPPORTED_CURRENCIES[code];
                void updateSettings({ currency: code, locale: meta?.defaultLocale || settings.locale });
              }}
            >
              {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>Locale</FieldLabel>
            <Select value={settings.locale} onChange={(e) => void updateSettings({ locale: e.target.value })}>
              <option value="en-PH">en-PH</option>
              <option value="en-US">en-US</option>
              <option value="en-GB">en-GB</option>
              <option value="en-SG">en-SG</option>
              <option value="en-AU">en-AU</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Timezone</FieldLabel>
            <Select value={settings.timezone} onChange={(e) => void updateSettings({ timezone: e.target.value })}>
              <option value="Asia/Manila">Asia/Manila</option>
              <option value="Asia/Singapore">Asia/Singapore</option>
              <option value="Asia/Tokyo">Asia/Tokyo</option>
              <option value="America/New_York">America/New_York</option>
              <option value="America/Los_Angeles">America/Los_Angeles</option>
              <option value="Europe/London">Europe/London</option>
              <option value="UTC">UTC</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Time Format</FieldLabel>
            <Select
              value={settings.timeFormat}
              onChange={(e) => void updateSettings({ timeFormat: e.target.value as '12h' | '24h' })}
            >
              <option value="12h">12-hour (AM/PM)</option>
              <option value="24h">24-hour</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Week Starts On</FieldLabel>
            <Select
              value={String(settings.weekStartDay)}
              onChange={(e) => void updateSettings({ weekStartDay: Number(e.target.value) as 0 | 1 })}
            >
              <option value="1">Monday</option>
              <option value="0">Sunday</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Financial Month Start Day (1–28)</FieldLabel>
            <Input
              type="number"
              min={1}
              max={28}
              value={settings.financialMonthStartDay}
              onChange={(e) =>
                void updateSettings({
                  financialMonthStartDay: Math.max(1, Math.min(28, Number(e.target.value) || 1)),
                })
              }
            />
          </div>
        </div>
      </section>

      {/* Finance & Productivity Defaults */}
      <form
        onSubmit={(e) => void handleSaveFinanceDefaults(e)}
        className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Finance &amp; Productivity Defaults</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel>Default Account</FieldLabel>
            <Select
              value={settings.defaultAccountId || ''}
              onChange={(e) => void updateSettings({ defaultAccountId: e.target.value })}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>Default Expense Category</FieldLabel>
            <Select
              value={settings.defaultExpenseCategoryId || ''}
              onChange={(e) => void updateSettings({ defaultExpenseCategoryId: e.target.value })}
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>Daily Expense Budget ({settings.currency})</FieldLabel>
            <Input type="number" step="0.01" value={dailyBudgetStr} onChange={(e) => setDailyBudgetStr(e.target.value)} className="font-mono" />
          </div>
          <div>
            <FieldLabel>Monthly Expense Budget ({settings.currency})</FieldLabel>
            <Input type="number" step="0.01" value={monthlyBudgetStr} onChange={(e) => setMonthlyBudgetStr(e.target.value)} className="font-mono" />
          </div>
          <div>
            <FieldLabel>Default Task Priority</FieldLabel>
            <Select
              value={settings.defaultTaskPriority}
              onChange={(e) => void updateSettings({ defaultTaskPriority: e.target.value as TaskPriority })}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Default Task View</FieldLabel>
            <Select
              value={settings.defaultTaskView}
              onChange={(e) => void updateSettings({ defaultTaskView: e.target.value as TaskViewMode })}
            >
              <option value="list">List</option>
              <option value="kanban">Kanban</option>
              <option value="today">Today</option>
              <option value="upcoming">Upcoming</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Focus Duration (Minutes)</FieldLabel>
            <Input
              type="number"
              min={5}
              max={120}
              value={settings.focusDurationMinutes}
              onChange={(e) =>
                void updateSettings({ focusDurationMinutes: Math.max(5, Math.min(120, Number(e.target.value) || 25)) })
              }
              className="font-mono"
            />
          </div>
          <div>
            <FieldLabel>Short / Long Break (Minutes)</FieldLabel>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="number"
                min={1}
                max={30}
                value={settings.shortBreakMinutes}
                onChange={(e) =>
                  void updateSettings({ shortBreakMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 5)) })
                }
                aria-label="Short break minutes"
                className="font-mono"
              />
              <Input
                type="number"
                min={5}
                max={60}
                value={settings.longBreakMinutes}
                onChange={(e) =>
                  void updateSettings({ longBreakMinutes: Math.max(5, Math.min(60, Number(e.target.value) || 15)) })
                }
                aria-label="Long break minutes"
                className="font-mono"
              />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button size="sm" type="submit">Save Financial Targets</Button>
          <div className="flex gap-3 text-xs">
            <Link to="/accounts" className="text-[#2563EB] hover:underline font-medium">Manage Accounts &amp; Categories →</Link>
            <Link to="/backup" className="text-[#2563EB] hover:underline font-medium">Backup &amp; Restore →</Link>
          </div>
        </div>
      </form>

      {/* Notification Preferences */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Notification Preferences</h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void toggleBrowserNotifications(!settings.browserNotificationsEnabled)}
          >
            <Bell className="w-3.5 h-3.5" />
            {settings.browserNotificationsEnabled ? 'Disable Browser Alerts' : 'Enable Browser Alerts'}
          </Button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
          {(Object.keys(settings.notificationPrefs) as Array<keyof typeof settings.notificationPrefs>).map((k) => (
            <label key={k} className="flex items-center gap-2 capitalize cursor-pointer">
              <input
                type="checkbox"
                checked={settings.notificationPrefs[k]}
                onChange={(e) =>
                  void updateSettings({
                    notificationPrefs: { ...settings.notificationPrefs, [k]: e.target.checked },
                  })
                }
              />
              <span>{k}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Data Management & Storage */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Data Management &amp; Local Storage</h2>
        {storageInfo && (
          <div className="text-xs font-mono text-slate-500 flex flex-wrap gap-4">
            <span>Estimated Usage: {storageInfo.usageMb} MB / {storageInfo.quotaMb} MB</span>
            <span>Persistent Storage: {storageInfo.persisted ? 'Granted' : 'Best-effort'}</span>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => void requestPersistentStorage()}>
            <Database className="w-4 h-4" />
            Request Persistent Storage
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await seedDemoWorkspace(getDatabase('demo'), true);
              pushToast({ title: 'Demo workspace reset to fresh 90-day data', variant: 'success' });
            }}
          >
            <RefreshCw className="w-4 h-4" />
            Reset Demo Workspace
          </Button>
          <Button size="sm" variant="danger" onClick={() => setResetPersonalOpen(true)}>
            <Trash2 className="w-4 h-4" />
            Reset Personal Workspace
          </Button>
        </div>
      </section>

      {/* About DailyOS */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 text-xs text-slate-600 dark:text-slate-300 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
          <span>About DailyOS {APP_VERSION}</span>
        </div>
        <p>Developer: <strong>Y &amp; B Technology</strong></p>
        <p>Active Workspace: <span className="font-mono">{workspace}</span> · Network Status: <strong>{isOnline ? 'Online' : 'Offline Mode'}</strong></p>
        <p className="text-slate-500 dark:text-slate-400">
          Privacy Guarantee: All records are persisted exclusively inside your browser&apos;s IndexedDB. No personal financial data is transmitted to external services, trackers, or paid APIs. Note that the eye privacy toggle visually masks balances on screen and is not a cryptographic lock.
        </p>
      </section>

      <ConfirmDialog
        open={resetPersonalOpen}
        onClose={() => setResetPersonalOpen(false)}
        onConfirm={async () => {
          await resetWorkspaceDatabase(getDatabase('personal'));
          pushToast({ title: 'Personal workspace cleared', variant: 'warning' });
          window.location.reload();
        }}
        title="Reset Personal Workspace"
        message="This permanently deletes all records in your personal DailyOS database (dailyos_personal). Export a JSON backup first if you want to keep your records."
        confirmLabel="Erase Personal Data"
        requireTypedText="RESET PERSONAL"
      />
    </div>
  );
};
