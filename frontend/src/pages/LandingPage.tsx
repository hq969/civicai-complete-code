import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Droplets,
  Languages,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrafficCone,
  HeartPulse,
  Wrench,
} from 'lucide-react';
import { analyticsApi } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { getHomeRouteForRole } from '../components/ProtectedRoute';
import type { PublicStats } from '../types';

const CATEGORIES_GRID = [
  { name: 'Roads and Infrastructure', desc: 'Potholes, broken pavements, damaged culverts', icon: <Wrench className="h-5 w-5" /> },
  { name: 'Waste Management', desc: 'Overflowing bins, uncollected household garbage', icon: <Trash2 className="h-5 w-5" /> },
  { name: 'Water Supply', desc: 'Low pressure, pipeline leakage, supply outages', icon: <Droplets className="h-5 w-5" /> },
  { name: 'Drainage and Sewage', desc: 'Clogged drains, waterlogging, open manholes', icon: <MapPin className="h-5 w-5" /> },
  { name: 'Electricity and Streetlights', desc: 'Dark street poles, flickering lamps, loose wires', icon: <Lightbulb className="h-5 w-5" /> },
  { name: 'Public Health and Sanitation', desc: 'Mosquito breeding, fogging, stagnant water', icon: <HeartPulse className="h-5 w-5" /> },
  { name: 'Traffic and Transportation', desc: 'Signal faults, junction safety, signage issues', icon: <TrafficCone className="h-5 w-5" /> },
  { name: 'Other Municipal Services', desc: 'Parks, civic amenities, public infrastructure', icon: <ClipboardCheck className="h-5 w-5" /> },
];

export function LandingPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<PublicStats | null>(null);

  useEffect(() => {
    analyticsApi
      .publicStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">CivicAI</span>
              <span className="ml-2 hidden rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800 sm:inline">
                Raipur Smart City
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3">
            {user ? (
              <Link
                to={getHomeRouteForRole(user.role)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950"
              >
                Open Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950"
                >
                  Register <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-teal-900 py-16 text-white sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-teal-200">
                  <Sparkles className="h-3.5 w-3.5" /> Powered by Google Gemini AI · Raipur Municipal Portal
                </div>
                <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl">
                  AI-Powered Civic Grievance Resolution for a Smarter Raipur
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-blue-100 sm:text-lg">
                  Report potholes, garbage overflow, water disruptions, drainage blocks, or broken streetlights in{' '}
                  <strong className="text-white">English or Hindi</strong>. CivicAI automatically classifies urgency,
                  routes to the right municipal department, and tracks every resolution step transparently.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link
                    to={user ? '/submit-complaint' : '/register'}
                    className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-lg hover:bg-orange-700"
                  >
                    Report a Civic Issue <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/20"
                  >
                    Track Existing Complaint
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
                  <p className="text-xs font-medium uppercase tracking-wider text-blue-200">Total Complaints</p>
                  <p className="mt-2 text-3xl font-extrabold">{stats ? stats.total_complaints : '—'}</p>
                  <p className="mt-1 text-xs text-blue-100">Logged in live city database</p>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
                  <p className="text-xs font-medium uppercase tracking-wider text-blue-200">Resolved Cases</p>
                  <p className="mt-2 text-3xl font-extrabold text-emerald-300">
                    {stats ? stats.resolved_complaints : '—'}
                  </p>
                  <p className="mt-1 text-xs text-blue-100">Verified municipal closures</p>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
                  <p className="text-xs font-medium uppercase tracking-wider text-blue-200">Resolution Rate</p>
                  <p className="mt-2 text-3xl font-extrabold text-teal-200">
                    {stats ? `${stats.resolution_rate}%` : '—'}
                  </p>
                  <p className="mt-1 text-xs text-blue-100">Across {stats?.departments_count ?? 7} departments</p>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
                  <p className="text-xs font-medium uppercase tracking-wider text-blue-200">Citizen Rating</p>
                  <p className="mt-2 text-3xl font-extrabold text-amber-300">
                    {stats && stats.avg_rating > 0 ? `${stats.avg_rating} / 5` : '5.0 / 5'}
                  </p>
                  <p className="mt-1 text-xs text-blue-100">Post-resolution satisfaction</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">How CivicAI Works</h2>
            <p className="mt-2 text-slate-600">From citizen report to verified municipal action in four transparent steps.</p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-4">
            {[
              {
                step: '01',
                title: 'Submit in English or Hindi',
                desc: 'Describe the issue, select your Raipur ward, and optionally attach a photo.',
                icon: <Languages className="h-5 w-5 text-blue-900" />,
              },
              {
                step: '02',
                title: 'Gemini AI Triage',
                desc: 'Structured AI classifies category, urgency, summary, keywords, and suggested department.',
                icon: <Cpu className="h-5 w-5 text-teal-700" />,
              },
              {
                step: '03',
                title: 'Department Dispatch',
                desc: 'Administrators assign the right Raipur municipal department and field officer.',
                icon: <ShieldCheck className="h-5 w-5 text-orange-600" />,
              },
              {
                step: '04',
                title: 'Track & Rate Resolution',
                desc: 'Follow live timeline updates, review resolution evidence, and submit 1–5 star feedback.',
                icon: <CheckCircle2 className="h-5 w-5 text-emerald-700" />,
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100">{item.icon}</div>
                  <span className="text-xs font-bold text-slate-400">STEP {item.step}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">Supported Civic Categories</h2>
                <p className="mt-2 text-slate-600">Comprehensive coverage across all Raipur Municipal Corporation services.</p>
              </div>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-900 hover:underline"
              >
                Start Reporting <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CATEGORIES_GRID.map((cat) => (
                <div
                  key={cat.name}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-5 transition hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-900">
                    {cat.icon}
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{cat.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{cat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-slate-900 py-10 text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-teal-400" />
            <span className="font-bold text-white">CivicAI</span>
            <span className="text-xs text-slate-400">· Smart City Complaint Platform · Raipur, Chhattisgarh</span>
          </div>
          <div className="flex gap-5 text-xs">
            <Link to="/login" className="hover:text-white">Sign In</Link>
            <Link to="/register" className="hover:text-white">Citizen Registration</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
