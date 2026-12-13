import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Wallet,
} from 'lucide-react';
import { getDatabase } from '../../database/database';
import { initializePersonalWorkspace } from '../../database/seed/defaults';
import { seedDemoWorkspace } from '../../database/seed/demoSeed';
import { restoreDatabaseBackup, validateBackupJson } from '../../services/backupService';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import type { TaskPriority, ThemeMode } from '../../types/database';
import { SUPPORTED_CURRENCIES, toMinorUnits } from '../../utilities/currency';
import { DailyOSLogo } from '../../components/common/DailyOSLogo';
import { Button, FieldLabel, Input, Select } from '../../components/ui/Primitives';

interface OnboardingWizardProps {
  onComplete: () => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ onComplete }) => {
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Step 2 — Personal Profile
  const [displayName, setDisplayName] = useState('');
  const [initials, setInitials] = useState('');
  const [language, setLanguage] = useState('en');
  const [currency, setCurrency] = useState('PHP');
  const [locale, setLocale] = useState('en-PH');
  const [timezone, setTimezone] = useState('Asia/Manila');

  // Step 3 — Financial Setup (major strings, optional)
  const [cashBal, setCashBal] = useState('');
  const [bankBal, setBankBal] = useState('');
  const [gcashBal, setGcashBal] = useState('');
  const [mayaBal, setMayaBal] = useState('');
  const [savingsBal, setSavingsBal] = useState('');
  const [monthlyIncomeTarget, setMonthlyIncomeTarget] = useState('50000');
  const [dailyBudget, setDailyBudget] = useState('1000');
  const [monthlyBudget, setMonthlyBudget] = useState('25000');

  // Step 4 — Productivity Preferences
  const [defaultTaskPriority, setDefaultTaskPriority] = useState<TaskPriority>('medium');
  const [workStartTime, setWorkStartTime] = useState('09:00');
  const [workEndTime, setWorkEndTime] = useState('18:00');
  const [focusDurationMinutes, setFocusDurationMinutes] = useState(25);
  const [weekStartDay, setWeekStartDay] = useState<0 | 1>(1);

  // Step 5 — Appearance
  const [theme, setTheme] = useState<ThemeMode>('light');

  const parseOptionalMinor = (val: string) => {
    if (!val.trim()) return 0;
    return toMinorUnits(val, currency);
  };

  const handleExploreDemo = async () => {
    setBusy(true);
    setError('');
    try {
      const demoDb = getDatabase('demo');
      await seedDemoWorkspace(demoDb, false);
      setWorkspace('demo');
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch demo workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const text = await file.text();
      const report = validateBackupJson(text, 'personal');
      if (!report.valid || !report.payload) {
        setError(report.errors.join(' '));
        return;
      }
      const personalDb = getDatabase('personal');
      await restoreDatabaseBackup(personalDb, report.payload);
      setWorkspace('personal');
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup restoration failed.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleInitializePersonal = async () => {
    setBusy(true);
    setError('');
    try {
      const personalDb = getDatabase('personal');
      await initializePersonalWorkspace(personalDb, {
        displayName: displayName.trim() || 'Alex',
        initials: initials.trim() || undefined,
        language,
        currency,
        locale,
        timezone,
        openingBalances: {
          cash: parseOptionalMinor(cashBal),
          bank: parseOptionalMinor(bankBal),
          gcash: parseOptionalMinor(gcashBal),
          maya: parseOptionalMinor(mayaBal),
          savings: parseOptionalMinor(savingsBal),
        },
        monthlyIncomeTargetMinor: parseOptionalMinor(monthlyIncomeTarget),
        dailyBudgetMinor: parseOptionalMinor(dailyBudget),
        monthlyBudgetMinor: parseOptionalMinor(monthlyBudget),
        defaultTaskPriority,
        workStartTime,
        workEndTime,
        focusDurationMinutes,
        weekStartDay,
        theme,
      });
      setWorkspace('personal');
      setStep(6);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Initialization failed.');
    } finally {
      setBusy(false);
    }
  };

  const stepLabels = ['Welcome', 'Profile', 'Finance', 'Workflow', 'Theme', 'Ready'] as const;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B14] flex flex-col justify-between px-4 py-8 sm:py-12">
      <div className="w-full max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <DailyOSLogo />
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Step {step} of 6
          </span>
        </div>

        {/* 6-Step Milestone Stepper */}
        <div className="mb-7">
          <div className="grid grid-cols-6 gap-1.5 mb-2">
            {stepLabels.map((lbl, idx) => {
              const num = idx + 1;
              const isDone = step > num;
              const isCurrent = step === num;
              return (
                <div key={lbl} className="flex flex-col items-center gap-1.5">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-semibold transition-colors ${
                      isDone
                        ? 'bg-emerald-500 text-white'
                        : isCurrent
                        ? 'bg-[var(--dailyos-accent)] text-white shadow-sm'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" /> : num}
                  </div>
                  <span
                    className={`hidden sm:block text-[11px] font-medium ${
                      isCurrent
                        ? 'text-slate-900 dark:text-white'
                        : isDone
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {lbl}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="h-1 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--dailyos-accent)] transition-all duration-300"
              style={{ width: `${(step / 6) * 100}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 sm:p-8 shadow-sm">
          {error && (
            <div className="mb-5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <motion.div
            key={step}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
          {step === 1 && (
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                Organize your day. Manage your money. Achieve your goals.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                DailyOS 2.0 unifies your tasks, notes, projects, job applications, habits, focus timer, and
                PocketFlow personal finance ledger in a private, offline-first workspace stored strictly on your device.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-100 dark:border-slate-800/80">
                <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#151F33]/40 p-3.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center mb-2.5">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">PocketFlow Engine</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Centavo-exact ledger for Cash, Bank, GCash, Maya, budgets, bills &amp; savings.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#151F33]/40 p-3.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2.5">
                    <Layers className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">18 Integrated Modules</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Tasks, projects, notes, calendar, career pipeline, habits, focus &amp; reports.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#151F33]/40 p-3.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-2.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">100% Local &amp; Offline</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Zero cloud lock-in, zero subscriptions, full JSON/Excel/PDF exports.
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Button size="lg" onClick={() => setStep(2)} disabled={busy} className="flex-1">
                  Start Fresh
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => void handleExploreDemo()}
                  disabled={busy}
                  className="flex-1"
                >
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  {busy ? 'Loading Demo...' : 'Explore Demo'}
                </Button>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Already have a DailyOS JSON backup?
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleRestoreFile(e)}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restore Existing Backup
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Personal Profile</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Configure your display name and regional formatting preferences.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="ob-name" required>Display Name</FieldLabel>
                  <Input
                    id="ob-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Juan Dela Cruz"
                    autoFocus
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-initials">Profile Initials (Optional)</FieldLabel>
                  <Input
                    id="ob-initials"
                    value={initials}
                    onChange={(e) => setInitials(e.target.value.toUpperCase().slice(0, 3))}
                    placeholder="Auto from name"
                    maxLength={3}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-currency">Preferred Currency</FieldLabel>
                  <Select
                    id="ob-currency"
                    value={currency}
                    onChange={(e) => {
                      const code = e.target.value;
                      setCurrency(code);
                      const meta = SUPPORTED_CURRENCIES[code];
                      if (meta) setLocale(meta.defaultLocale);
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
                  <FieldLabel htmlFor="ob-locale">Locale</FieldLabel>
                  <Select id="ob-locale" value={locale} onChange={(e) => setLocale(e.target.value)}>
                    <option value="en-PH">en-PH (Philippines)</option>
                    <option value="en-US">en-US (United States)</option>
                    <option value="en-GB">en-GB (United Kingdom)</option>
                    <option value="en-SG">en-SG (Singapore)</option>
                    <option value="en-AU">en-AU (Australia)</option>
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="ob-tz">Time Zone</FieldLabel>
                  <Select id="ob-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                    <option value="Asia/Manila">Asia/Manila (PHT, UTC+8)</option>
                    <option value="Asia/Singapore">Asia/Singapore (SGT, UTC+8)</option>
                    <option value="Asia/Tokyo">Asia/Tokyo (JST, UTC+9)</option>
                    <option value="America/New_York">America/New_York (EST/EDT)</option>
                    <option value="America/Los_Angeles">America/Los_Angeles (PST/PDT)</option>
                    <option value="Europe/London">Europe/London (GMT/BST)</option>
                    <option value="UTC">UTC</option>
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="ob-lang">Preferred Language</FieldLabel>
                  <Select id="ob-lang" value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option value="en">English (with Filipino Smart Entry)</option>
                    <option value="fil">Filipino / English</option>
                  </Select>
                </div>
              </div>

              <div className="mt-8 flex justify-between">
                <Button variant="secondary" onClick={() => setStep(1)}>
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>
                <Button
                  onClick={() => {
                    if (!displayName.trim()) {
                      setError('Please enter your display name to continue.');
                      return;
                    }
                    setError('');
                    setStep(3);
                  }}
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Financial Setup</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Enter optional opening balances and budget targets in {currency}. Leave blank to start at zero.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="ob-cash">Cash Opening Balance ({currency})</FieldLabel>
                  <Input id="ob-cash" type="number" step="0.01" value={cashBal} onChange={(e) => setCashBal(e.target.value)} placeholder="0.00" />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-bank">Bank Account Opening Balance</FieldLabel>
                  <Input id="ob-bank" type="number" step="0.01" value={bankBal} onChange={(e) => setBankBal(e.target.value)} placeholder="0.00" />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-gcash">GCash Opening Balance</FieldLabel>
                  <Input id="ob-gcash" type="number" step="0.01" value={gcashBal} onChange={(e) => setGcashBal(e.target.value)} placeholder="0.00" />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-maya">Maya Opening Balance</FieldLabel>
                  <Input id="ob-maya" type="number" step="0.01" value={mayaBal} onChange={(e) => setMayaBal(e.target.value)} placeholder="0.00" />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-savings">Savings Opening Balance</FieldLabel>
                  <Input id="ob-savings" type="number" step="0.01" value={savingsBal} onChange={(e) => setSavingsBal(e.target.value)} placeholder="0.00" />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-income">Monthly Income Target</FieldLabel>
                  <Input id="ob-income" type="number" step="0.01" value={monthlyIncomeTarget} onChange={(e) => setMonthlyIncomeTarget(e.target.value)} placeholder="50000" />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-daily-b">Daily Expense Budget</FieldLabel>
                  <Input id="ob-daily-b" type="number" step="0.01" value={dailyBudget} onChange={(e) => setDailyBudget(e.target.value)} placeholder="1000" />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-monthly-b">Monthly Expense Budget</FieldLabel>
                  <Input id="ob-monthly-b" type="number" step="0.01" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} placeholder="25000" />
                </div>
              </div>

              <div className="mt-8 flex justify-between">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setStep(4)}>
                    Skip
                  </Button>
                  <Button onClick={() => setStep(4)}>
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Productivity Preferences</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Customize your daily workflow, focus timer defaults, and calendar week start.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="ob-prio">Default Task Priority</FieldLabel>
                  <Select
                    id="ob-prio"
                    value={defaultTaskPriority}
                    onChange={(e) => setDefaultTaskPriority(e.target.value as TaskPriority)}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="ob-focus">Focus Session Duration (Minutes)</FieldLabel>
                  <Input
                    id="ob-focus"
                    type="number"
                    min={5}
                    max={120}
                    value={focusDurationMinutes}
                    onChange={(e) => setFocusDurationMinutes(Math.max(5, Number(e.target.value) || 25))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-wstart">Preferred Work Start Time</FieldLabel>
                  <Input id="ob-wstart" type="time" value={workStartTime} onChange={(e) => setWorkStartTime(e.target.value)} />
                </div>
                <div>
                  <FieldLabel htmlFor="ob-wend">Preferred Work End Time</FieldLabel>
                  <Input id="ob-wend" type="time" value={workEndTime} onChange={(e) => setWorkEndTime(e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="ob-week">Week Starting Day</FieldLabel>
                  <Select
                    id="ob-week"
                    value={String(weekStartDay)}
                    onChange={(e) => setWeekStartDay(Number(e.target.value) as 0 | 1)}
                  >
                    <option value="1">Monday</option>
                    <option value="0">Sunday</option>
                  </Select>
                </div>
              </div>

              <div className="mt-8 flex justify-between">
                <Button variant="secondary" onClick={() => setStep(3)}>
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>
                <Button onClick={() => setStep(5)}>
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {step === 5 && (
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Choose Appearance</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Select your preferred visual mode. You can switch themes anytime from the top bar or Settings.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    { id: 'light', label: 'Light Mode', desc: 'Clean high-contrast daylight workspace', icon: <Sun className="w-5 h-5" /> },
                    { id: 'dark', label: 'Dark Mode', desc: 'Deep slate surfaces for low-light focus', icon: <Moon className="w-5 h-5" /> },
                    { id: 'system', label: 'System Default', desc: 'Automatically matches your OS theme', icon: <Database className="w-5 h-5" /> },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTheme(opt.id);
                      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
                      document.documentElement.classList.toggle(
                        'dark',
                        opt.id === 'dark' || (opt.id === 'system' && prefersDark)
                      );
                    }}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      theme === opt.id
                        ? 'border-[#2563EB] bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[#2563EB] mb-2">{opt.icon}</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{opt.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{opt.desc}</div>
                  </button>
                ))}
              </div>

              <div className="mt-8 flex justify-between">
                <Button variant="secondary" onClick={() => setStep(4)}>
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>
                <Button onClick={() => void handleInitializePersonal()} disabled={busy}>
                  {busy ? 'Initializing Database...' : 'Initialize Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="text-center py-6">
              <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Welcome to DailyOS, {displayName || 'Alex'}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Your personal offline IndexedDB workspace has been initialized with 5 financial accounts, 28 default categories, and your budget targets.
              </p>
              <div className="mt-7 flex justify-center">
                <Button size="lg" onClick={onComplete}>
                  Open Executive Overview
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
          </motion.div>
        </div>
      </div>

      <footer className="mt-8 text-center text-xs text-slate-400 dark:text-slate-500">
        DailyOS 2.0 · Engineered by Y &amp; B Technology · Offline-First Personal Intelligence
      </footer>
    </div>
  );
};
