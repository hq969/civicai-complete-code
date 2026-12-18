import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../components/DashboardLayout';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { analyticsApi, complaintsApi } from '../services/api';
import type { AnalyticsOverview, CategoryStat, Complaint, TrendPoint } from '../types';
import { formatDateTime, getErrorMessage } from '../utils/formatters';

export function AdminDashboardPage() {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [recentComplaints, setRecentComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [ov, cats, tr, comp] = await Promise.all([
          analyticsApi.overview(),
          analyticsApi.categories(),
          analyticsApi.trends(14),
          complaintsApi.list({ page: 1, page_size: 8 }),
        ]);
        if (!active) return;
        setOverview(ov);
        setCategories(cats);
        setTrends(tr);
        setRecentComplaints(comp.items);
      } catch (err) {
        if (active) setError(getErrorMessage(err, 'Failed to load admin overview.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const cards = [
    {
      label: 'Total Complaints',
      value: overview?.total_complaints ?? '—',
      icon: <ClipboardList className="h-5 w-5 text-blue-900" />,
      accent: 'border-l-4 border-l-blue-900',
    },
    {
      label: 'Pending Complaints',
      value: overview?.pending_complaints ?? '—',
      icon: <Clock className="h-5 w-5 text-amber-600" />,
      accent: 'border-l-4 border-l-amber-500',
    },
    {
      label: 'In Progress',
      value: overview?.in_progress_complaints ?? '—',
      icon: <Wrench className="h-5 w-5 text-teal-700" />,
      accent: 'border-l-4 border-l-teal-600',
    },
    {
      label: 'Resolved Complaints',
      value: overview?.resolved_complaints ?? '—',
      icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
      accent: 'border-l-4 border-l-emerald-600',
    },
    {
      label: 'High / Critical Priority',
      value: overview?.high_priority_complaints ?? '—',
      icon: <Flame className="h-5 w-5 text-rose-600" />,
      accent: 'border-l-4 border-l-rose-600',
    },
  ];

  return (
    <DashboardLayout
      title="Municipal Admin Dashboard"
      subtitle="Live city-wide complaint overview, AI triage insights, and operational KPIs."
    >
      {error && (
        <div role="alert" className="mb-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${c.accent}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</span>
              {c.icon}
            </div>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">{loading ? '—' : c.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Complaints by Category</h2>
            <Link to="/admin/analytics" className="text-xs font-semibold text-blue-900 hover:underline">
              Full Analytics
            </Link>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories} margin={{ top: 5, right: 10, left: -15, bottom: 45 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10 }}
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Complaints" fill="#1E3A8A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">14-Day Complaint Volume</h2>
            <span className="text-xs font-semibold text-teal-700">
              Resolution Rate: {overview ? `${overview.resolution_rate}%` : '—'}
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends} margin={{ top: 5, right: 10, left: -15, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="submitted" name="Submitted" fill="#EA580C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recent Citizen Complaints</h2>
          <Link
            to="/admin/complaints"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 hover:underline"
          >
            Manage All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Tracking ID</th>
                <th className="px-3 py-2.5">Title & Ward</th>
                <th className="px-3 py-2.5">Department</th>
                <th className="px-3 py-2.5">Priority</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentComplaints.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-3 py-3 font-mono text-xs font-semibold text-blue-900">
                    <Link to={`/complaints/${c.id}`} className="hover:underline">
                      {c.tracking_number}
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <Link to={`/complaints/${c.id}`} className="font-semibold text-slate-900 hover:text-blue-900">
                      {c.title}
                    </Link>
                    <p className="text-xs text-slate-500">{c.ward_number}</p>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-700">
                    {c.assigned_department_name || 'Unassigned'}
                  </td>
                  <td className="px-3 py-3">
                    <PriorityBadge priority={c.priority} />
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500">{formatDateTime(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardLayout>
  );
}
