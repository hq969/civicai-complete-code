import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../components/DashboardLayout';
import { analyticsApi } from '../services/api';
import type {
  AnalyticsOverview,
  CategoryStat,
  DepartmentPerformanceStat,
  PriorityStat,
  TrendPoint,
} from '../types';
import { getErrorMessage } from '../utils/formatters';

const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#64748B',
  MEDIUM: '#0284C7',
  HIGH: '#D97706',
  CRITICAL: '#DC2626',
};

export function AnalyticsPage() {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [priorities, setPriorities] = useState<PriorityStat[]>([]);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [deptPerf, setDeptPerf] = useState<DepartmentPerformanceStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [ov, cat, pri, tr, dept] = await Promise.all([
          analyticsApi.overview(),
          analyticsApi.categories(),
          analyticsApi.priorities(),
          analyticsApi.trends(14),
          analyticsApi.departments(),
        ]);
        if (!active) return;
        setOverview(ov);
        setCategories(cat);
        setPriorities(pri);
        setTrends(tr);
        setDeptPerf(dept);
      } catch (err) {
        if (active) setError(getErrorMessage(err, 'Failed to load analytics data.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <DashboardLayout
      title="City Analytics & Performance"
      subtitle="Real-time municipal resolution metrics computed from live database records."
    >
      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resolution Rate</p>
          <p className="mt-2 text-3xl font-extrabold text-teal-700">
            {loading || !overview ? '—' : `${overview.resolution_rate}%`}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Citizen Rating</p>
          <p className="mt-2 text-3xl font-extrabold text-amber-600">
            {loading || !overview ? '—' : `${overview.avg_rating} / 5`}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">High / Critical Cases</p>
          <p className="mt-2 text-3xl font-extrabold text-rose-600">
            {loading || !overview ? '—' : overview.high_priority_complaints}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Complaints</p>
          <p className="mt-2 text-3xl font-extrabold text-blue-900">
            {loading || !overview ? '—' : overview.total_complaints}
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">Complaints by Category</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories} margin={{ top: 5, right: 10, left: -15, bottom: 50 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 10 }} angle={-25} textAnchor="end" interval={0} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Complaints" fill="#1E3A8A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">Complaints by Urgency / Priority</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={priorities}
                  dataKey="count"
                  nameKey="priority"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label
                >
                  {priorities.map((entry) => (
                    <Cell key={entry.priority} fill={PRIORITY_COLORS[entry.priority] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-4 text-base font-bold text-slate-900">Daily Submission vs. Resolution Trend (14 Days)</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends} margin={{ top: 5, right: 15, left: -15, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="submitted"
                  name="Submitted"
                  stroke="#EA580C"
                  fill="#FED7AA"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="resolved"
                  name="Resolved"
                  stroke="#0F766E"
                  fill="#99F6E4"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-slate-900">Department Performance</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Total Assigned</th>
                <th className="px-4 py-3">Resolved</th>
                <th className="px-4 py-3">Active / Pending</th>
                <th className="px-4 py-3">Resolution Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deptPerf.map((d) => (
                <tr key={d.department_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{d.department_name}</td>
                  <td className="px-4 py-3">{d.total_assigned}</td>
                  <td className="px-4 py-3 text-emerald-700 font-semibold">{d.resolved_count}</td>
                  <td className="px-4 py-3 text-amber-700 font-semibold">{d.pending_count}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full bg-teal-600" style={{ width: `${d.resolution_rate}%` }} />
                      </div>
                      <span className="text-xs font-semibold text-slate-700">{d.resolution_rate}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardLayout>
  );
}
