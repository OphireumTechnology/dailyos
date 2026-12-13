import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Briefcase, Calendar, Edit2, ExternalLink, History, Plus, Search, Trash2 } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../../components/ui/Primitives';
import { useActiveDb, useCurrencyFormatter, useSettings } from '../../hooks/useAppHooks';
import {
  calculateJobAnalytics,
  deleteJobApplication,
  saveJobApplication,
  updateJobApplicationStatus,
} from '../../services/productivityService';
import { useUIStore } from '../../stores/uiStore';
import type {
  EmploymentType,
  JobApplication,
  JobApplicationStatus,
  JobSource,
  WorkArrangement,
} from '../../types/database';
import { formatInputAmount, toMinorUnits } from '../../utilities/currency';
import { formatDisplayDate, getTodayBusinessDate } from '../../utilities/dates';
import { sanitizeExternalUrl } from '../../utilities/validation';

const STATUS_OPTIONS: Array<{ value: JobApplicationStatus; label: string }> = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'screening', label: 'Screening' },
  { value: 'assessment', label: 'Assessment' },
  { value: 'initial_interview', label: 'Initial Interview' },
  { value: 'technical_interview', label: 'Technical Interview' },
  { value: 'final_interview', label: 'Final Interview' },
  { value: 'offer_received', label: 'Offer Received' },
  { value: 'hired', label: 'Hired' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

const PIPELINE_GROUPS: Array<{ title: string; color: string; statuses: JobApplicationStatus[] }> = [
  { title: 'Saved & Applied', color: '#64748B', statuses: ['saved', 'applied'] },
  { title: 'Screening & Assessment', color: '#F59E0B', statuses: ['screening', 'assessment'] },
  { title: 'Interviews', color: '#2563EB', statuses: ['initial_interview', 'technical_interview', 'final_interview'] },
  { title: 'Offers & Closed', color: '#10B981', statuses: ['offer_received', 'hired', 'rejected', 'withdrawn'] },
];

export const JobApplicationsPage: React.FC = () => {
  const db = useActiveDb();
  const settings = useSettings();
  const fmt = useCurrencyFormatter();
  const pushToast = useUIStore((s) => s.pushToast);

  const applications = useLiveQuery(() => db.jobApplications.toArray(), [db]) ?? [];
  const history = useLiveQuery(() => db.applicationHistory.toArray(), [db]) ?? [];

  const analytics = useMemo(
    () => calculateJobAnalytics(applications, history),
    [applications, history]
  );

  const [view, setView] = useState<'table' | 'pipeline'>('table');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [workFilter, setWorkFilter] = useState('all');
  const [minSalaryStr, setMinSalaryStr] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JobApplication | null>(null);
  const [historyApp, setHistoryApp] = useState<JobApplication | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [draggedAppId, setDraggedAppId] = useState<string | null>(null);
  const [dragOverGroup, setDragOverGroup] = useState<string | null>(null);

  // Form fields
  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [source, setSource] = useState<JobSource>('LinkedIn');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('full_time');
  const [workArrangement, setWorkArrangement] = useState<WorkArrangement>('remote');
  const [location, setLocation] = useState('');
  const [salaryStr, setSalaryStr] = useState('');
  const [applicationDate, setApplicationDate] = useState(() => getTodayBusinessDate(settings.timezone));
  const [interviewDate, setInterviewDate] = useState('');
  const [interviewTime, setInterviewTime] = useState('');
  const [interviewUrl, setInterviewUrl] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [recruiterName, setRecruiterName] = useState('');
  const [recruiterEmail, setRecruiterEmail] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [status, setStatus] = useState<JobApplicationStatus>('applied');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let minSalMinor = 0;
    try {
      if (minSalaryStr.trim()) minSalMinor = toMinorUnits(minSalaryStr, settings.currency);
    } catch {
      minSalMinor = 0;
    }

    return applications
      .filter((a) => {
        if (sourceFilter !== 'all' && a.source !== sourceFilter) return false;
        if (workFilter !== 'all' && a.workArrangement !== workFilter) return false;
        if (minSalMinor > 0 && (a.expectedSalaryMinor ?? 0) < minSalMinor) return false;
        if (q && !`${a.company} ${a.jobTitle} ${a.location || ''}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (b.applicationDate || b.createdAt).localeCompare(a.applicationDate || a.createdAt));
  }, [applications, search, sourceFilter, workFilter, minSalaryStr, settings.currency]);

  const openNew = () => {
    setEditing(null);
    setCompany('');
    setJobTitle('');
    setSource('LinkedIn');
    setEmploymentType('full_time');
    setWorkArrangement('remote');
    setLocation('');
    setSalaryStr('');
    setApplicationDate(getTodayBusinessDate(settings.timezone));
    setInterviewDate('');
    setInterviewTime('');
    setInterviewUrl('');
    setFollowUpDate('');
    setRecruiterName('');
    setRecruiterEmail('');
    setJobUrl('');
    setJobDescription('');
    setStatus('applied');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (a: JobApplication) => {
    setEditing(a);
    setCompany(a.company);
    setJobTitle(a.jobTitle);
    setSource(a.source);
    setEmploymentType(a.employmentType || 'full_time');
    setWorkArrangement(a.workArrangement);
    setLocation(a.location || '');
    setSalaryStr(a.expectedSalaryMinor ? formatInputAmount(a.expectedSalaryMinor, a.currency) : '');
    setApplicationDate(a.applicationDate || '');
    setInterviewDate(a.interviewDate || '');
    setInterviewTime(a.interviewTime || '');
    setInterviewUrl(a.interviewUrl || '');
    setFollowUpDate(a.followUpDate || '');
    setRecruiterName(a.recruiterName || '');
    setRecruiterEmail(a.recruiterEmail || '');
    setJobUrl(a.jobUrl || '');
    setJobDescription(a.jobDescription || '');
    setStatus(a.status);
    setNotes(a.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const expectedSalaryMinor = salaryStr.trim() ? toMinorUnits(salaryStr, settings.currency) : undefined;
      await saveJobApplication(db, {
        id: editing?.id,
        company: company.trim(),
        jobTitle: jobTitle.trim(),
        source,
        employmentType,
        workArrangement,
        location: location.trim() || undefined,
        currency: settings.currency,
        expectedSalaryMinor,
        applicationDate: applicationDate || undefined,
        interviewDate: interviewDate || undefined,
        interviewTime: interviewTime || undefined,
        interviewUrl: interviewUrl.trim() || undefined,
        followUpDate: followUpDate || undefined,
        recruiterName: recruiterName.trim() || undefined,
        recruiterEmail: recruiterEmail.trim() || undefined,
        jobUrl: jobUrl.trim() || undefined,
        jobDescription: jobDescription.trim() || undefined,
        status,
        notes: notes.trim() || undefined,
      });
      pushToast({ title: editing ? 'Application updated' : 'Application added', variant: 'success' });
      setModalOpen(false);
    } catch (err) {
      pushToast({
        title: 'Unable to save application',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Applications"
        description="Track roles, recruiter contacts, scheduled interviews (synced to Calendar), and stage conversion rates."
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="w-4 h-4" />
            Add Application
          </Button>
        }
      />

      {/* Funnel Analytics KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: 'Submitted', value: String(analytics.totalSubmitted) },
          { label: 'Active', value: String(analytics.activeCount) },
          { label: 'Reached Interview', value: String(analytics.reachedInterviewCount) },
          { label: 'Offers / Hired', value: `${analytics.reachedOfferCount} / ${analytics.hiredCount}` },
          {
            label: 'Interview Conv.',
            value: analytics.interviewConversionRate === null ? 'N/A' : `${analytics.interviewConversionRate}%`,
          },
          {
            label: 'Offer Conv.',
            value: analytics.offerConversionRate === null ? 'N/A' : `${analytics.offerConversionRate}%`,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters & View Switch */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setView('table')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              view === 'table' ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
            }`}
          >
            Table View
          </button>
          <button
            type="button"
            onClick={() => setView('pipeline')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              view === 'pipeline' ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
            }`}
          >
            Kanban Pipeline
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company or role..." className="pl-9" />
          </div>
          <Select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
            <option value="all">All Sources</option>
            {['LinkedIn', 'Indeed', 'JobStreet', 'OnlineJobs.ph', 'Company Website', 'Referral', 'Other'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select value={workFilter} onChange={(e) => setWorkFilter(e.target.value)}>
            <option value="all">All Arrangements</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">Onsite</option>
          </Select>
          <Input
            type="number"
            value={minSalaryStr}
            onChange={(e) => setMinSalaryStr(e.target.value)}
            placeholder={`Min Salary (${settings.currency})`}
            className="font-mono"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="w-5 h-5" />}
          title="No job applications found"
          description="Track your career search across LinkedIn, JobStreet, OnlineJobs.ph, and company portals."
          action={<Button onClick={openNew}>Log First Application</Button>}
        />
      ) : view === 'pipeline' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PIPELINE_GROUPS.map((group) => {
            const list = filtered.filter((a) => group.statuses.includes(a.status));
            const isDropTarget = dragOverGroup === group.title;
            return (
              <div
                key={group.title}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverGroup !== group.title) setDragOverGroup(group.title);
                }}
                onDragLeave={() => {
                  if (dragOverGroup === group.title) setDragOverGroup(null);
                }}
                onDrop={async () => {
                  setDragOverGroup(null);
                  if (draggedAppId) {
                    const targetStatus = group.statuses[0];
                    await updateJobApplicationStatus(db, draggedAppId, targetStatus);
                    setDraggedAppId(null);
                  }
                }}
                className={`rounded-xl border p-3 min-h-[380px] space-y-2.5 transition-all ${
                  isDropTarget
                    ? 'border-[var(--dailyos-accent)] ring-2 ring-[var(--dailyos-accent)]/25 bg-blue-50/40 dark:bg-blue-950/25'
                    : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-[#0B1120]'
                }`}
              >
                <div className="flex items-center justify-between px-1.5 pb-2.5 border-b border-slate-200/70 dark:border-slate-800/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: group.color }} />
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{group.title}</h3>
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-400 tabular-nums">{list.length}</span>
                </div>
                {list.length === 0 ? (
                  <div className="h-24 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[11px] text-slate-400 dark:text-slate-500">
                    Drop applications here
                  </div>
                ) : (
                  list.map((app) => (
                    <div
                      key={app.id}
                      draggable
                      onDragStart={() => setDraggedAppId(app.id)}
                      onDragEnd={() => {
                        setDraggedAppId(null);
                        setDragOverGroup(null);
                      }}
                      className={`rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-3.5 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-grab active:cursor-grabbing ${
                        draggedAppId === app.id ? 'opacity-55 scale-[0.98]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{app.company}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{app.jobTitle}</div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button type="button" onClick={() => setHistoryApp(app)} title="Status history" className="p-1 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors">
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => openEdit(app)} title="Edit" className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-2">
                        <span className="capitalize">{app.workArrangement}</span>
                        <span>· {app.source}</span>
                        {app.expectedSalaryMinor ? <span className="font-mono tabular-nums">· {fmt(app.expectedSalaryMinor)}</span> : null}
                      </div>
                      {app.interviewDate && (
                        <div className="text-xs text-[#2563EB] dark:text-blue-400 flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3 h-3" /> Interview {app.interviewDate}
                        </div>
                      )}
                      <Select
                        value={app.status}
                        onChange={(e) => void updateJobApplicationStatus(db, app.id, e.target.value as JobApplicationStatus)}
                        className="text-xs py-1 min-h-[32px]"
                      >
                        {STATUS_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </Select>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#151F33]/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-4 pr-3">Company &amp; Role</th>
                <th className="py-3 px-3">Source / Setup</th>
                <th className="py-3 px-3">Expected Salary</th>
                <th className="py-3 px-3">Interview</th>
                <th className="py-3 px-3">Stage</th>
                <th className="py-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50/80 dark:hover:bg-[#151F33]/50 transition-colors">
                  <td className="py-3 pl-4 pr-3">
                    <div className="font-medium text-slate-900 dark:text-white">{app.company}</div>
                    <div className="text-xs text-slate-500">{app.jobTitle}</div>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 capitalize">
                    {app.source} · {app.workArrangement}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs tabular-nums">
                    {app.expectedSalaryMinor ? fmt(app.expectedSalaryMinor) : '—'}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    {app.interviewDate ? `${formatDisplayDate(app.interviewDate, settings.locale)} ${app.interviewTime || ''}` : '—'}
                  </td>
                  <td className="py-3 px-3">
                    <Select
                      value={app.status}
                      onChange={(e) => void updateJobApplicationStatus(db, app.id, e.target.value as JobApplicationStatus)}
                      className="text-xs py-1 min-h-[32px] w-40"
                    >
                      {STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="py-3 pr-4 text-right whitespace-nowrap">
                    {sanitizeExternalUrl(app.jobUrl) && (
                      <a
                        href={sanitizeExternalUrl(app.jobUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open job posting"
                        className="inline-block p-1.5 text-slate-400 hover:text-[#2563EB]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setHistoryApp(app)}
                      title="View status history"
                      aria-label={`View status history for ${app.company}`}
                      className="p-1.5 text-slate-400 hover:text-[#2563EB] cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => openEdit(app)} title="Edit" className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setDeleteId(app.id)} title="Delete" className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Application Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Job Application' : 'New Job Application'} maxWidth="xl">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Company</FieldLabel>
              <Input value={company} onChange={(e) => setCompany(e.target.value)} required autoFocus />
            </div>
            <div>
              <FieldLabel required>Job Title</FieldLabel>
              <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} required />
            </div>
            <div>
              <FieldLabel>Source</FieldLabel>
              <Select value={source} onChange={(e) => setSource(e.target.value as JobSource)}>
                {['LinkedIn', 'Indeed', 'JobStreet', 'OnlineJobs.ph', 'Company Website', 'Referral', 'Other'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Employment Type</FieldLabel>
              <Select value={employmentType} onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}>
                <option value="full_time">Full-Time</option>
                <option value="part_time">Part-Time</option>
                <option value="contract">Contract</option>
                <option value="freelance">Freelance</option>
                <option value="internship">Internship</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Work Arrangement</FieldLabel>
              <Select value={workArrangement} onChange={(e) => setWorkArrangement(e.target.value as WorkArrangement)}>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">Onsite</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Status</FieldLabel>
              <Select value={status} onChange={(e) => setStatus(e.target.value as JobApplicationStatus)}>
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Expected Salary ({settings.currency})</FieldLabel>
              <Input type="number" value={salaryStr} onChange={(e) => setSalaryStr(e.target.value)} className="font-mono" />
            </div>
            <div>
              <FieldLabel>Application Date</FieldLabel>
              <Input type="date" value={applicationDate} onChange={(e) => setApplicationDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Location</FieldLabel>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Metro Manila / Remote" />
            </div>
            <div>
              <FieldLabel>Interview Date</FieldLabel>
              <Input type="date" value={interviewDate} onChange={(e) => setInterviewDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Interview Time</FieldLabel>
              <Input type="time" value={interviewTime} onChange={(e) => setInterviewTime(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Interview Meeting URL</FieldLabel>
              <Input type="url" value={interviewUrl} onChange={(e) => setInterviewUrl(e.target.value)} placeholder="https://meet.google.com/..." />
            </div>
            <div>
              <FieldLabel>Follow-up Date</FieldLabel>
              <Input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Job Listing URL</FieldLabel>
              <Input type="url" value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} placeholder="https://..." />
            </div>
            <div>
              <FieldLabel>Recruiter Name</FieldLabel>
              <Input value={recruiterName} onChange={(e) => setRecruiterName(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Recruiter Email</FieldLabel>
              <Input type="email" value={recruiterEmail} onChange={(e) => setRecruiterEmail(e.target.value)} />
            </div>
          </div>
          <div>
            <FieldLabel>Job Description Summary</FieldLabel>
            <Textarea rows={2} value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Key responsibilities or requirements..." />
          </div>
          <div>
            <FieldLabel>Notes</FieldLabel>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Save Application'}</Button>
          </div>
        </form>
      </Modal>

      {/* Stage History Audit Modal */}
      <Modal
        open={!!historyApp}
        onClose={() => setHistoryApp(null)}
        title={historyApp ? `Stage History — ${historyApp.company}` : ''}
        subtitle={historyApp?.jobTitle}
      >
        {historyApp && (() => {
          const appHist = history
            .filter((h) => h.applicationId === historyApp.id)
            .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
          const safeMeet = sanitizeExternalUrl(historyApp.interviewUrl);
          return (
            <div className="space-y-4">
              {safeMeet && (
                <a
                  href={safeMeet}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Interview Meeting Link
                </a>
              )}
              {appHist.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No stage transitions recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {appHist.map((h) => (
                    <div key={h.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white capitalize">
                          {h.fromStatus ? `${h.fromStatus.replace('_', ' ')} → ` : ''}
                          {h.toStatus.replace('_', ' ')}
                        </div>
                        {h.note && <div className="text-slate-500 mt-0.5">{h.note}</div>}
                      </div>
                      <span className="font-mono text-slate-400 shrink-0">
                        {h.changedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) {
            await deleteJobApplication(db, deleteId);
            pushToast({ title: 'Application removed', variant: 'info' });
          }
        }}
        title="Delete Job Application"
        message="Remove this application and its stage progression history?"
        confirmLabel="Delete"
      />
    </div>
  );
};
