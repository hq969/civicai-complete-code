import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Clock, Search } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { useAuth } from '../contexts/AuthContext';
import { complaintsApi } from '../services/api';
import type { Complaint, ComplaintStatus } from '../types';
import { COMPLAINT_STATUSES, formatDateTime, formatStatusLabel, getErrorMessage } from '../utils/formatters';

export function OfficerDashboardPage() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | ''>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await complaintsApi.list({
        search,
        status: statusFilter,
        page: 1,
        page_size: 50,
      });
      setComplaints(res.items);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load your department complaint queue.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const activeCount = complaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length;
  const resolvedCount = complaints.filter((c) => c.status === 'RESOLVED').length;

  return (
    <DashboardLayout
      title={user?.department_name ? `${user.department_name} Queue` : 'Officer Dashboard'}
      subtitle="Inspect complaints assigned to your department, update field progress, and submit resolution evidence."
    >
      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assigned to Dept</span>
            <ClipboardList className="h-5 w-5 text-blue-900" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{loading ? '—' : complaints.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pending Action</span>
            <Clock className="h-5 w-5 text-amber-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{loading ? '—' : activeCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resolved</span>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{loading ? '—' : resolvedCount}</p>
        </div>
      </div>

      <div className="mt-6 mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assigned complaints..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ComplaintStatus | '')}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {formatStatusLabel(s)}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">Loading assigned complaints...</p>
        ) : complaints.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No complaints currently assigned to your department.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tracking ID</th>
                  <th className="px-4 py-3">Complaint & Ward</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-blue-900">
                      {c.tracking_number}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{c.title}</p>
                      <p className="text-xs text-slate-500">
                        {c.ward_number} · {c.location}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{formatDateTime(c.updated_at)}</td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/complaints/${c.id}`}
                        className="inline-flex items-center rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950"
                      >
                        Update Progress
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
