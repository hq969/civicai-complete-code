import type { ComplaintStatus, PriorityLevel } from '../types';

export const COMPLAINT_CATEGORIES = [
  'Roads and Infrastructure',
  'Waste Management',
  'Water Supply',
  'Drainage and Sewage',
  'Electricity and Streetlights',
  'Public Health and Sanitation',
  'Traffic and Transportation',
  'Other',
] as const;

export const COMPLAINT_STATUSES: ComplaintStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
  'REOPENED',
];

export const PRIORITY_LEVELS: PriorityLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export const RAIPUR_WARDS = [
  'Ward 1 - Veer Savarkar Nagar',
  'Ward 10 - Gudhiyari',
  'Ward 19 - Pandri',
  'Ward 24 - Civil Lines North',
  'Ward 28 - Shankar Nagar',
  'Ward 35 - Telibandha',
  'Ward 42 - Civil Lines',
  'Ward 48 - Tatibandh',
  'Ward 55 - Samta Colony',
  'Ward 62 - Devendra Nagar',
];

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatStatusLabel(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '';
  if (apiBase.startsWith('http')) {
    const origin = new URL(apiBase).origin;
    return `${origin}${path}`;
  }
  return path;
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (typeof err === 'object' && err !== null) {
    const maybeAxios = err as {
      response?: { data?: { detail?: unknown; errors?: Array<{ field?: string; message?: string }> } };
      message?: string;
    };
    const data = maybeAxios.response?.data;
    if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
      return data.errors.map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`).join('; ');
    }
    if (typeof data?.detail === 'string') {
      return data.detail;
    }
    if (Array.isArray(data?.detail)) {
      return data.detail.map((d: { msg?: string }) => d.msg || 'Invalid input').join('; ');
    }
    if (maybeAxios.message) {
      return maybeAxios.message;
    }
  }
  return fallback;
}
