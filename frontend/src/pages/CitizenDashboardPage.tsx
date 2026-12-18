import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, Clock, FilePlus2, FileText, ArrowRight } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { useAuth } from '../contexts/AuthContext';
import { complaintsApi, notificationsApi } from '../services/api';
import type { Complaint, NotificationItem } from '../types';
import { formatDateTime, getErrorMessage } from '../utils/formatters';

export function CitizenDashboardPage() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [compRes, notifRes] = await Promise.all([
          complaintsApi.list({ page: 1, page_size: 50 }),
          notificationsApi.list(),
        ]);
        if (!active) return;
        setComplaints(compRes.items);
        setNotifications(notifRes.items.slice(0, 4));
      } catch (err) {
        if (active) setError(getErrorMessage(err, 'Unable to load dashboard data.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, []);

  const totalCount = complaints.length;
  const activeCount = complaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length;
  const resolvedCount = complaints.filter((c) => c.status === 'RESOLVED').length;

  return (
    <DashboardLayout
      title={`Welcome, ${user?.full_name || 'Citizen'}`}
      subtitle="Submit civic issues, monitor AI analysis, and track municipal resolution progress."
    >
      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-blue-900 to-teal-800 p-6 text-white shadow-sm sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold">Spotted a civic problem in Raipur?</h2>
          <p className="mt-1 text-sm text-blue-100">
            Report in English or Hindi — Gemini AI will triage urgency and route it to the right department.
          </p>
        </div>
        <Link
          to="/submit-complaint"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-orange-700"
        >
          <FilePlus2 className="h-4 w-4" /> Submit New Complaint
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Submitted</span>
            <FileText className="h-5 w-5 text-blue-900" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{loading ? '—' : totalCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active & Pending</span>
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

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Recent Complaints</h3>
            <Link to="/my-complaints" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 hover:underline">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading your complaints...</p>
          ) : complaints.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-sm font-medium text-slate-700">You have not submitted any complaints yet.</p>
              <Link
                to="/submit-complaint"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white"
              >
                <FilePlus2 className="h-4 w-4" /> Report Your First Issue
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {complaints.slice(0, 5).map((c) => (
                <Link
                  key={c.id}
                  to={`/complaints/${c.id}`}
                  className="flex flex-col gap-2 py-3.5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-900">{c.tracking_number}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-500">{c.ward_number}</span>
                    </div>
                    <p className="truncate text-sm font-semibold text-slate-900">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.category}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <PriorityBadge priority={c.priority} />
                    <StatusBadge status={c.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Bell className="h-4 w-4 text-teal-700" /> Recent Updates
            </h3>
            <Link to="/notifications" className="text-xs font-semibold text-blue-900 hover:underline">
              All
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="space-y-3">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`rounded-lg border p-3 ${
                    n.is_read ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50/50'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  <p className="mt-1.5 text-[11px] text-slate-400">{formatDateTime(n.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
