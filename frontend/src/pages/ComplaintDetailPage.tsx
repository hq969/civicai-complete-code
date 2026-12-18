import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  MapPin,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { ComplaintTimeline } from '../components/ComplaintTimeline';
import { AIAnalysisCard } from '../components/AIAnalysisCard';
import { useAuth } from '../contexts/AuthContext';
import { complaintsApi, departmentsApi, feedbackApi, authApi } from '../services/api';
import type { Complaint, ComplaintStatus, Department, PriorityLevel, User } from '../types';
import {
  COMPLAINT_STATUSES,
  PRIORITY_LEVELS,
  formatDateTime,
  formatStatusLabel,
  getErrorMessage,
  resolveMediaUrl,
} from '../utils/formatters';

export function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const complaintId = Number(id);

  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [officers, setOfficers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Admin & Officer management state
  const [editStatus, setEditStatus] = useState<ComplaintStatus>('SUBMITTED');
  const [editPriority, setEditPriority] = useState<PriorityLevel>('MEDIUM');
  const [editDeptId, setEditDeptId] = useState<string>('');
  const [editOfficerId, setEditOfficerId] = useState<string>('');
  const [remarks, setRemarks] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  // Reopen & Feedback state
  const [reopenReason, setReopenReason] = useState('');
  const [showReopen, setShowReopen] = useState(false);
  const [rating, setRating] = useState(5);
  const [feedbackComments, setFeedbackComments] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const loadComplaint = useCallback(async () => {
    if (!complaintId) return;
    setLoading(true);
    setError('');
    try {
      const data = await complaintsApi.getById(complaintId);
      setComplaint(data);
      setEditStatus(data.status);
      setEditPriority(data.priority);
      setEditDeptId(data.assigned_department_id ? String(data.assigned_department_id) : '');
      setEditOfficerId(data.assigned_officer_id ? String(data.assigned_officer_id) : '');
      setResolutionNotes(data.resolution_notes || '');

      if (user?.role === 'ADMIN') {
        const [deptList, officerList] = await Promise.all([
          departmentsApi.list(),
          authApi.listUsers({ role: 'OFFICER' }),
        ]);
        setDepartments(deptList);
        setOfficers(officerList);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load complaint details.'));
    } finally {
      setLoading(false);
    }
  }, [complaintId, user?.role]);

  useEffect(() => {
    loadComplaint();
  }, [loadComplaint]);

  const handleStaffUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setSavingUpdate(true);
    setError('');
    setActionMsg('');
    try {
      const payload: Parameters<typeof complaintsApi.update>[1] = {
        status: editStatus,
        remarks: remarks || undefined,
        resolution_notes: resolutionNotes || undefined,
      };
      if (user?.role === 'ADMIN') {
        payload.priority = editPriority;
        payload.assigned_department_id = editDeptId ? Number(editDeptId) : null;
        payload.assigned_officer_id = editOfficerId ? Number(editOfficerId) : null;
      }
      await complaintsApi.update(complaint.id, payload);
      setRemarks('');
      setActionMsg('Complaint updated successfully.');
      await loadComplaint();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update complaint.'));
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleEvidenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !complaint) return;
    setUploadingEvidence(true);
    setError('');
    try {
      await complaintsApi.uploadEvidence(complaint.id, file);
      setActionMsg('Resolution evidence uploaded.');
      await loadComplaint();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to upload resolution evidence.'));
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setError('');
    try {
      await complaintsApi.reopen(complaint.id, reopenReason);
      setShowReopen(false);
      setReopenReason('');
      setActionMsg('Complaint reopened for municipal follow-up.');
      await loadComplaint();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to reopen complaint.'));
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setSubmittingFeedback(true);
    setError('');
    try {
      await feedbackApi.create({
        complaint_id: complaint.id,
        rating,
        comments: feedbackComments || undefined,
      });
      setActionMsg('Thank you! Your resolution feedback has been recorded.');
      await loadComplaint();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to submit feedback.'));
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleWithdraw = async () => {
    if (!complaint) return;
    try {
      await complaintsApi.remove(complaint.id);
      navigate('/my-complaints');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to withdraw complaint.'));
    }
  };

  const filteredOfficers = editDeptId
    ? officers.filter((o) => o.department_id === Number(editDeptId))
    : officers;

  return (
    <DashboardLayout
      title={complaint ? `Tracking ${complaint.tracking_number}` : 'Complaint Details'}
      subtitle={complaint?.title || 'View live status timeline, AI classification, and resolution history.'}
    >
      <div className="mb-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {actionMsg && (
        <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Loading complaint details...
        </div>
      ) : !complaint ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600">
          Complaint not found or access denied.
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-900">
                    {complaint.tracking_number}
                  </span>
                  <PriorityBadge priority={complaint.priority} />
                  <StatusBadge status={complaint.status} />
                </div>
                <h2 className="mt-3 text-xl font-bold text-slate-900">{complaint.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Submitted {formatDateTime(complaint.created_at)}
                  {complaint.citizen_name ? ` by ${complaint.citizen_name}` : ''} · Language:{' '}
                  {complaint.preferred_language}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {user?.role === 'CITIZEN' && complaint.status === 'SUBMITTED' && (
                  <button
                    type="button"
                    onClick={handleWithdraw}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Withdraw
                  </button>
                )}
                {(user?.role === 'CITIZEN' || user?.role === 'ADMIN') &&
                  (complaint.status === 'RESOLVED' || complaint.status === 'REJECTED') && (
                    <button
                      type="button"
                      onClick={() => setShowReopen((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800 hover:bg-orange-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reopen Complaint
                    </button>
                  )}
              </div>
            </div>

            {showReopen && (
              <form onSubmit={handleReopen} className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-4">
                <label htmlFor="reopen-reason" className="block text-xs font-semibold text-orange-950">
                  Reason for reopening
                </label>
                <textarea
                  id="reopen-reason"
                  required
                  minLength={5}
                  rows={2}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-orange-300 bg-white px-3 py-2 text-sm"
                  placeholder="Explain why the resolution is incomplete or unsatisfactory..."
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReopen(false)}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    Confirm Reopen
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 grid gap-6 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Citizen Description</h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                    {complaint.description}
                  </p>
                </div>

                {complaint.attachment_path && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Citizen Photo Evidence</h3>
                    <img
                      src={resolveMediaUrl(complaint.attachment_path) || ''}
                      alt="Citizen uploaded evidence"
                      className="mt-2 max-h-64 rounded-xl border border-slate-200 object-cover"
                    />
                  </div>
                )}

                {(complaint.resolution_notes || complaint.resolution_evidence_path) && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                      Resolution Notes & Evidence
                    </h3>
                    {complaint.resolution_notes && (
                      <p className="mt-1 text-sm text-emerald-950">{complaint.resolution_notes}</p>
                    )}
                    {complaint.resolution_evidence_path && (
                      <img
                        src={resolveMediaUrl(complaint.resolution_evidence_path) || ''}
                        alt="Officer resolution evidence"
                        className="mt-3 max-h-56 rounded-lg border border-emerald-200 object-cover"
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
                <div>
                  <p className="text-xs font-medium text-slate-500">Category</p>
                  <p className="font-semibold text-slate-900">{complaint.category}</p>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div>
                    <p className="text-xs font-medium text-slate-500">Location & Ward</p>
                    <p className="font-semibold text-slate-900">{complaint.ward_number}</p>
                    <p className="text-xs text-slate-600">{complaint.location}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div>
                    <p className="text-xs font-medium text-slate-500">Assigned Department</p>
                    <p className="font-semibold text-slate-900">
                      {complaint.assigned_department_name || 'Pending Assignment'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div>
                    <p className="text-xs font-medium text-slate-500">Assigned Officer</p>
                    <p className="font-semibold text-slate-900">
                      {complaint.assigned_officer_name || 'Not assigned yet'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <AIAnalysisCard
            complaintId={complaint.id}
            analysis={complaint.ai_analysis}
            isAdmin={user?.role === 'ADMIN'}
            onUpdated={loadComplaint}
          />

          {(user?.role === 'ADMIN' || user?.role === 'OFFICER') && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                {user.role === 'ADMIN' ? 'Admin Triage & Assignment Controls' : 'Officer Progress & Resolution Controls'}
              </h3>
              <form onSubmit={handleStaffUpdate} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ComplaintStatus)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {COMPLAINT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {formatStatusLabel(s)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {user.role === 'ADMIN' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">Priority</label>
                        <select
                          value={editPriority}
                          onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          {PRIORITY_LEVELS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700">Department</label>
                        <select
                          value={editDeptId}
                          onChange={(e) => {
                            setEditDeptId(e.target.value);
                            setEditOfficerId('');
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="">Unassigned</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.department_name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700">Department Officer</label>
                        <select
                          value={editOfficerId}
                          onChange={(e) => setEditOfficerId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="">Any Department Officer</option>
                          {filteredOfficers.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Timeline Remarks</label>
                    <input
                      type="text"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Short note for citizen tracking timeline..."
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Resolution Notes</label>
                    <input
                      type="text"
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Work carried out / field completion summary..."
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <Upload className="h-4 w-4 text-blue-900" />
                    {uploadingEvidence ? 'Uploading Evidence...' : 'Upload Resolution Evidence Photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleEvidenceUpload}
                      disabled={uploadingEvidence}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={savingUpdate}
                    className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                  >
                    {savingUpdate ? 'Saving Update...' : 'Save Status & Assignment'}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="mb-4 text-base font-bold text-slate-900">Complaint Progress & Audit Timeline</h3>
            <ComplaintTimeline currentStatus={complaint.status} history={complaint.history} />
          </section>

          {complaint.status === 'RESOLVED' && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">Citizen Resolution Feedback</h3>
              {complaint.feedback ? (
                <div className="mt-3 rounded-xl bg-amber-50/60 border border-amber-200 p-4">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-5 w-5 ${
                          star <= complaint.feedback!.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                        }`}
                      />
                    ))}
                    <span className="ml-2 text-sm font-bold text-slate-900">
                      {complaint.feedback.rating} / 5
                    </span>
                  </div>
                  {complaint.feedback.comments && (
                    <p className="mt-2 text-sm text-slate-700">{complaint.feedback.comments}</p>
                  )}
                </div>
              ) : user?.role === 'CITIZEN' ? (
                <form onSubmit={handleFeedbackSubmit} className="mt-4 space-y-4">
                  <div>
                    <p className="text-xs font-medium text-slate-700">Rate the resolution (1 to 5 stars)</p>
                    <div className="mt-2 flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          aria-label={`Rate ${star} stars`}
                          className="rounded-lg p-1 hover:bg-slate-100"
                        >
                          <Star
                            className={`h-6 w-6 ${
                              star <= rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="feedback-comments" className="block text-xs font-medium text-slate-700">
                      Comments (Optional)
                    </label>
                    <textarea
                      id="feedback-comments"
                      rows={3}
                      value={feedbackComments}
                      onChange={(e) => setFeedbackComments(e.target.value)}
                      placeholder="Share your experience with the municipal resolution..."
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingFeedback}
                    className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                  >
                    {submittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                  </button>
                </form>
              ) : (
                <p className="mt-2 text-sm text-slate-500">Citizen has not submitted feedback yet.</p>
              )}
            </section>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
