import { formatStatusLabel } from '../utils/formatters';

const STATUS_STYLES: Record<string, string> = {
  SUBMITTED: 'bg-slate-100 text-slate-800 border-slate-300',
  UNDER_REVIEW: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  ASSIGNED: 'bg-blue-50 text-blue-800 border-blue-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 border-amber-300',
  RESOLVED: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-200',
  REOPENED: 'bg-orange-50 text-orange-800 border-orange-300',
};

const PRIORITY_STYLES: Record<string, string> = {
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  MEDIUM: 'bg-sky-50 text-sky-800 border-sky-200',
  HIGH: 'bg-amber-50 text-amber-900 border-amber-300',
  CRITICAL: 'bg-red-50 text-red-800 border-red-300',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}>
      {formatStatusLabel(status)}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const style = PRIORITY_STYLES[priority] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}>
      {priority}
    </span>
  );
}
