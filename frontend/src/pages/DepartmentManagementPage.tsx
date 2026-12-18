import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Check, Edit3, Plus, UserPlus, X } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { authApi, departmentsApi } from '../services/api';
import type { Department, User, UserRole } from '../types';
import { getErrorMessage } from '../utils/formatters';

export function DepartmentManagementPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // New department form
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [creatingDept, setCreatingDept] = useState(false);

  // Edit department inline state
  const [editingDeptId, setEditingDeptId] = useState<number | null>(null);
  const [editDeptName, setEditDeptName] = useState('');
  const [editDeptDesc, setEditDeptDesc] = useState('');
  const [savingDeptEdit, setSavingDeptEdit] = useState(false);

  // New officer/user form
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPhone, setUserPhone] = useState('+919826100099');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState<UserRole>('OFFICER');
  const [userDeptId, setUserDeptId] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [depts, userList] = await Promise.all([departmentsApi.list(), authApi.listUsers()]);
      setDepartments(depts);
      setUsers(userList);
      if (!userDeptId && depts.length > 0) {
        setUserDeptId(String(depts[0].id));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load departments and users.'));
    } finally {
      setLoading(false);
    }
  }, [userDeptId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingDept(true);
    setError('');
    setSuccess('');
    try {
      await departmentsApi.create({ department_name: deptName, description: deptDesc || undefined });
      setDeptName('');
      setDeptDesc('');
      setSuccess('Department created successfully.');
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to create department.'));
    } finally {
      setCreatingDept(false);
    }
  };

  const startEditDept = (dept: Department) => {
    setEditingDeptId(dept.id);
    setEditDeptName(dept.department_name);
    setEditDeptDesc(dept.description || '');
  };

  const handleSaveDeptEdit = async (deptId: number) => {
    setSavingDeptEdit(true);
    setError('');
    setSuccess('');
    try {
      await departmentsApi.update(deptId, {
        department_name: editDeptName,
        description: editDeptDesc,
      });
      setEditingDeptId(null);
      setSuccess('Department updated successfully.');
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to update department.'));
    } finally {
      setSavingDeptEdit(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setError('');
    setSuccess('');
    try {
      await authApi.createUser({
        full_name: userName,
        email: userEmail,
        phone: userPhone,
        password: userPassword,
        role: userRole,
        department_id: userRole === 'OFFICER' && userDeptId ? Number(userDeptId) : null,
      });
      setUserName('');
      setUserEmail('');
      setUserPassword('');
      setSuccess('User account provisioned successfully.');
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to create user account.'));
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleActive = async (target: User) => {
    setError('');
    setSuccess('');
    try {
      await authApi.updateUser(target.id, { is_active: !target.is_active });
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update user status.'));
    }
  };

  const handleUserDeptChange = async (target: User, newDeptId: string) => {
    setError('');
    setSuccess('');
    try {
      await authApi.updateUser(target.id, {
        role: 'OFFICER',
        department_id: newDeptId ? Number(newDeptId) : null,
      });
      setSuccess(`Updated department assignment for ${target.full_name}.`);
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update officer department.'));
    }
  };

  return (
    <DashboardLayout
      title="Departments & User Management"
      subtitle="Manage municipal departments, field officers, and platform user permissions."
    >
      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-blue-900" /> Add Municipal Department
          </h2>
          <form onSubmit={handleCreateDept} className="mt-4 space-y-3">
            <input
              type="text"
              required
              minLength={2}
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="Department Name (e.g. Parks & Horticulture)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              placeholder="Responsibilities & scope..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={creatingDept}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" /> {creatingDept ? 'Creating...' : 'Create Department'}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-teal-700" /> Provision Officer / Staff Account
          </h2>
          <form onSubmit={handleCreateUser} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="Full Name"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
              placeholder="Official Email"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              required
              value={userPhone}
              onChange={(e) => setUserPhone(e.target.value)}
              placeholder="Mobile Number"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={userPassword}
              onChange={(e) => setUserPassword(e.target.value)}
              placeholder="Initial Password (min 8 chars)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={userRole}
              onChange={(e) => setUserRole(e.target.value as UserRole)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="OFFICER">Department Officer</option>
              <option value="ADMIN">Administrator</option>
              <option value="CITIZEN">Citizen</option>
            </select>
            {userRole === 'OFFICER' && (
              <select
                value={userDeptId}
                onChange={(e) => setUserDeptId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.department_name}
                  </option>
                ))}
              </select>
            )}
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creatingUser}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" /> {creatingUser ? 'Provisioning...' : 'Provision Account'}
              </button>
            </div>
          </form>
        </section>
      </div>

      <section className="mt-6">
        <h2 className="mb-3 text-base font-bold text-slate-900">Municipal Departments ({departments.length})</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Loading departments...</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((d) => (
              <div key={d.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                {editingDeptId === d.id ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editDeptName}
                      onChange={(e) => setEditDeptName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                    />
                    <textarea
                      rows={2}
                      value={editDeptDesc}
                      onChange={(e) => setEditDeptDesc(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingDeptId(null)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs"
                      >
                        <X className="h-3 w-3" /> Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingDeptEdit}
                        onClick={() => handleSaveDeptEdit(d.id)}
                        className="inline-flex items-center gap-1 rounded bg-blue-900 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        <Check className="h-3 w-3" /> Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{d.department_name}</h3>
                      <button
                        type="button"
                        onClick={() => startEditDept(d)}
                        aria-label={`Edit ${d.department_name}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{d.description || 'No description'}</p>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                      <span className="font-medium text-slate-600">Officers: {d.officer_count}</span>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-900">
                        Active Cases: {d.active_complaints_count}
                      </span>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-bold text-slate-900">Platform Users ({users.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Name</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5">Role</th>
                <th className="px-3 py-2.5">Department</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-3 py-3 font-medium text-slate-900">{u.full_name}</td>
                  <td className="px-3 py-3 text-xs text-slate-600">{u.email}</td>
                  <td className="px-3 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-600">
                    {u.role === 'OFFICER' ? (
                      <select
                        value={u.department_id ? String(u.department_id) : ''}
                        onChange={(e) => handleUserDeptChange(u, e.target.value)}
                        aria-label={`Department for ${u.full_name}`}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.department_name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className="text-xs font-semibold text-blue-900 hover:underline"
                    >
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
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
