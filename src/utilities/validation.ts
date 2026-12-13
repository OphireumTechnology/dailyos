import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { z } from 'zod';

export const businessDateRegex = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reject unsafe protocols (javascript:, data:, vbscript:) and only allow http/https URLs.
 */
export function isValidSafeUrl(url: string | undefined | null): boolean {
  if (!url || !url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeExternalUrl(url: string | undefined | null): string | undefined {
  if (!url || !url.trim()) return undefined;
  return isValidSafeUrl(url) ? url.trim() : undefined;
}

/**
 * Neutralize spreadsheet formula injection in CSV exports (cells starting with =, +, -, @, tab, CR).
 */
export function sanitizeSpreadsheetCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Render Markdown safely using marked + DOMPurify, stripping dangerous HTML/JS.
 */
export function renderSafeMarkdown(markdown: string): string {
  if (!markdown) return '';
  const rawHtml = marked.parse(markdown, { async: false, breaks: true, gfm: true }) as string;
  return DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
  });
}

export const transactionInputSchema = z.object({
  type: z.enum(['income', 'expense', 'transfer']),
  status: z.enum(['posted', 'pending', 'cancelled']).default('posted'),
  amountMinor: z.number().int().positive('Amount must be greater than zero'),
  currency: z.string().min(3).max(3),
  accountId: z.string().min(1, 'Account is required'),
  destinationAccountId: z.string().optional(),
  categoryId: z.string().optional(),
  projectId: z.string().optional(),
  merchant: z.string().max(120).optional(),
  description: z.string().min(1, 'Description is required').max(240),
  paymentMethod: z.string().max(60).optional(),
  transactionDate: z.string().regex(businessDateRegex, 'Use YYYY-MM-DD date format'),
  transactionTime: z.string().optional(),
  tags: z.array(z.string()).default([]),
  notes: z.string().max(2000).optional(),
  recurrenceId: z.string().optional(),
  occurrenceKey: z.string().optional(),
}).refine(
  (data) => data.type !== 'transfer' || (!!data.destinationAccountId && data.destinationAccountId !== data.accountId),
  {
    message: 'Transfer requires a different destination account',
    path: ['destinationAccountId'],
  }
);

export const accountInputSchema = z.object({
  name: z.string().min(1, 'Account name is required').max(80),
  type: z.enum(['cash', 'bank', 'digital_wallet', 'savings', 'other']),
  openingBalanceMinor: z.number().int(),
  currency: z.string().min(3).max(3),
  color: z.string().min(4),
  icon: z.string().min(1),
  description: z.string().max(300).optional(),
  includeInAvailableBalance: z.boolean().default(true),
});

export const taskInputSchema = z.object({
  title: z.string().min(1, 'Task title is required').max(200),
  description: z.string().max(4000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  status: z.enum(['todo', 'in_progress', 'waiting', 'completed', 'cancelled']),
  dueDate: z.string().regex(businessDateRegex).optional().or(z.literal('')),
  dueTime: z.string().optional(),
  startDate: z.string().regex(businessDateRegex).optional().or(z.literal('')),
  projectId: z.string().optional(),
  tags: z.array(z.string()).default([]),
  estimatedMinutes: z.number().int().min(1).max(10000).optional(),
});

export const projectInputSchema = z.object({
  name: z.string().min(1, 'Project name is required').max(140),
  description: z.string().max(3000).optional(),
  clientName: z.string().max(120).optional(),
  category: z.string().min(1).max(80),
  startDate: z.string().regex(businessDateRegex).optional().or(z.literal('')),
  deadline: z.string().regex(businessDateRegex).optional().or(z.literal('')),
  status: z.enum(['planning', 'development', 'testing', 'on_hold', 'completed', 'cancelled']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  estimatedBudgetMinor: z.number().int().min(0),
  contractValueMinor: z.number().int().min(0),
  repositoryUrl: z.string().optional().refine((val) => isValidSafeUrl(val), 'Invalid repository URL (must start with http:// or https://)'),
  websiteUrl: z.string().optional().refine((val) => isValidSafeUrl(val), 'Invalid website URL (must start with http:// or https://)'),
  notes: z.string().max(4000).optional(),
});

export const jobApplicationInputSchema = z.object({
  company: z.string().min(1, 'Company name is required').max(120),
  jobTitle: z.string().min(1, 'Job title is required').max(140),
  jobDescription: z.string().max(6000).optional(),
  jobUrl: z.string().optional().refine((val) => isValidSafeUrl(val), 'Invalid job URL'),
  source: z.enum(['LinkedIn', 'Indeed', 'JobStreet', 'OnlineJobs.ph', 'Company Website', 'Referral', 'Other']),
  employmentType: z.enum(['full_time', 'part_time', 'contract', 'freelance', 'internship']),
  workArrangement: z.enum(['remote', 'hybrid', 'onsite']),
  location: z.string().max(120).optional(),
  currency: z.string().min(3).max(3).default('PHP'),
  expectedSalaryMinor: z.number().int().min(0).optional(),
  applicationDate: z.string().regex(businessDateRegex).optional().or(z.literal('')),
  recruiterName: z.string().max(120).optional(),
  recruiterEmail: z.string().email('Invalid email').optional().or(z.literal('')),
  interviewDate: z.string().regex(businessDateRegex).optional().or(z.literal('')),
  interviewTime: z.string().optional(),
  interviewUrl: z.string().optional().refine((val) => isValidSafeUrl(val), 'Invalid interview URL'),
  followUpDate: z.string().regex(businessDateRegex).optional().or(z.literal('')),
  status: z.enum([
    'saved',
    'applied',
    'screening',
    'assessment',
    'initial_interview',
    'technical_interview',
    'final_interview',
    'offer_received',
    'hired',
    'rejected',
    'withdrawn',
  ]),
  notes: z.string().max(4000).optional(),
});
