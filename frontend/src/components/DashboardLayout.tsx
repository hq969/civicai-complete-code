import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { notificationsApi } from '../services/api';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

export function DashboardLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadUnread = async () => {
      try {
        const res = await notificationsApi.list();
        if (active) setUnreadCount(res.unread_count);
      } catch {
        // Ignore transient badge fetch errors
      }
    };
    loadUnread();
    const timer = setInterval(loadUnread, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const navItems: NavItem[] = (() => {
    if (!user) return [];
    if (user.role === 'ADMIN') {
      return [
        { to: '/admin', label: 'Admin Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
        { to: '/admin/complaints', label: 'All Complaints', icon: <ClipboardList className="h-4 w-4" /> },
        { to: '/admin/departments', label: 'Departments & Users', icon: <Building2 className="h-4 w-4" /> },
        { to: '/admin/analytics', label: 'City Analytics', icon: <BarChart3 className="h-4 w-4" /> },
        { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
        { to: '/profile', label: 'My Profile', icon: <UserIcon className="h-4 w-4" /> },
      ];
    }
    if (user.role === 'OFFICER') {
      return [
        { to: '/officer', label: 'Department Queue', icon: <Wrench className="h-4 w-4" />, end: true },
        { to: '/admin/analytics', label: 'City Analytics', icon: <BarChart3 className="h-4 w-4" /> },
        { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
        { to: '/profile', label: 'My Profile', icon: <UserIcon className="h-4 w-4" /> },
      ];
    }
    return [
      { to: '/dashboard', label: 'Citizen Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
      { to: '/submit-complaint', label: 'Submit Complaint', icon: <FilePlus2 className="h-4 w-4" /> },
      { to: '/my-complaints', label: 'My Complaints', icon: <ClipboardList className="h-4 w-4" /> },
      { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
      { to: '/profile', label: 'Profile', icon: <UserIcon className="h-4 w-4" /> },
    ];
  })();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">CivicAI</span>
              <p className="text-[11px] font-medium text-teal-700">Raipur Smart City</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Primary sidebar navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-900 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.to === '/notifications' && unreadCount > 0 && (
                <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 rounded-lg bg-slate-50 p-3">
            <p className="truncate text-sm font-semibold text-slate-900">{user?.full_name}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
            <span className="mt-1.5 inline-block rounded bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
              {user?.role}
              {user?.department_name ? ` · ${user.department_name}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-slate-900 sm:text-xl">{title}</h1>
              {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/notifications"
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-orange-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
