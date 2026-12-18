import { CheckCircle2, Clock, AlertCircle, RotateCcw } from 'lucide-react';
import type { ComplaintHistoryItem, ComplaintStatus } from '../types';
import { formatDateTime, formatStatusLabel } from '../utils/formatters';

const MILESTONES: Array<{ key: ComplaintStatus; label: string }> = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'ASSIGNED', label: 'Assigned' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'RESOLVED', label: 'Resolved' },
];

function getStepIndex(status: ComplaintStatus): number {
  switch (status) {
    case 'SUBMITTED':
    case 'UNDER_REVIEW':
      return 0;
    case 'ASSIGNED':
    case 'REOPENED':
      return 1;
    case 'IN_PROGRESS':
      return 2;
    case 'RESOLVED':
      return 3;
    case 'REJECTED':
      return 1;
    default:
      return 0;
  }
}

export function ComplaintTimeline({
  currentStatus,
  history,
}: {
  currentStatus: ComplaintStatus;
  history: ComplaintHistoryItem[];
}) {
  const activeStep = getStepIndex(currentStatus);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {MILESTONES.map((step, idx) => {
            const isCompleted = currentStatus === 'RESOLVED' ? true : idx < activeStep;
            const isCurrent = idx === activeStep && currentStatus !== 'RESOLVED';
            return (
              <div key={step.key} className="flex items-center gap-3 sm:flex-1">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-blue-900 text-white ring-4 ring-blue-100'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isCompleted ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                </div>
                <div className="min-w-0">
                  <p className={`text-xs font-semibold ${isCurrent || isCompleted ? 'text-slate-900' : 'text-slate-500'}`}>
                    {step.label}
                  </p>
                  {idx === activeStep && currentStatus === 'REOPENED' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700">
                      <RotateCcw className="h-3 w-3" /> Reopened
                    </span>
                  )}
                  {idx === activeStep && currentStatus === 'REJECTED' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700">
                      <AlertCircle className="h-3 w-3" /> Rejected
                    </span>
                  )}
                </div>
                {idx < MILESTONES.length - 1 && (
                  <div
                    className={`hidden h-0.5 flex-1 sm:block ${
                      idx < activeStep ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h4 className="mb-3 text-sm font-semibold text-slate-800">Audit History</h4>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">No status history recorded yet.</p>
        ) : (
          <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
            {history.map((item) => (
              <li key={item.id} className="relative">
                <span className="absolute -left-[27px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-900 text-white">
                  <Clock className="h-2.5 w-2.5" />
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {item.previous_status
                      ? `${formatStatusLabel(item.previous_status)} → ${formatStatusLabel(item.new_status)}`
                      : formatStatusLabel(item.new_status)}
                  </p>
                  <time className="text-xs text-slate-500">{formatDateTime(item.created_at)}</time>
                </div>
                {item.remarks && <p className="mt-1 text-sm text-slate-700">{item.remarks}</p>}
                {item.updated_by_name && (
                  <p className="mt-0.5 text-xs text-slate-500">Updated by {item.updated_by_name}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
