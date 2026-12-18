import { useState } from 'react';
import { Sparkles, RefreshCw, AlertTriangle, Edit3, Check, X } from 'lucide-react';
import { aiApi } from '../services/api';
import type { AIAnalysis, PriorityLevel } from '../types';
import { COMPLAINT_CATEGORIES, PRIORITY_LEVELS, getErrorMessage } from '../utils/formatters';
import { PriorityBadge } from './Badges';

export function AIAnalysisCard({
  complaintId,
  analysis,
  isAdmin,
  onUpdated,
}: {
  complaintId: number;
  analysis?: AIAnalysis | null;
  isAdmin: boolean;
  onUpdated: () => Promise<void> | void;
}) {
  const [retrying, setRetrying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [error, setError] = useState('');

  const [category, setCategory] = useState(analysis?.detected_category || COMPLAINT_CATEGORIES[0]);
  const [priority, setPriority] = useState<PriorityLevel>(analysis?.detected_priority || 'MEDIUM');
  const [department, setDepartment] = useState(analysis?.recommended_department || '');
  const [summary, setSummary] = useState(analysis?.ai_summary || '');
  const [action, setAction] = useState(analysis?.recommended_action || '');

  const handleRetry = async () => {
    setRetrying(true);
    setError('');
    try {
      await aiApi.analyze(complaintId);
      await onUpdated();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to re-run AI analysis.'));
    } finally {
      setRetrying(false);
    }
  };

  const openEditor = () => {
    if (analysis) {
      setCategory(analysis.detected_category);
      setPriority(analysis.detected_priority);
      setDepartment(analysis.recommended_department);
      setSummary(analysis.ai_summary);
      setAction(analysis.recommended_action);
    }
    setEditing(true);
  };

  const handleSaveCorrection = async () => {
    setSavingEdit(true);
    setError('');
    try {
      await aiApi.correctAnalysis(complaintId, {
        detected_category: category,
        detected_priority: priority,
        recommended_department: department,
        ai_summary: summary,
        recommended_action: action,
        apply_to_complaint: true,
      });
      setEditing(false);
      await onUpdated();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save AI classification corrections.'));
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">Gemini AI Triage Intelligence</h3>
            <p className="text-xs text-slate-500">
              {analysis
                ? `Model: ${analysis.model_name} · Confidence: ${Math.round(analysis.confidence_score * 100)}%`
                : 'Analysis pending'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && analysis && !editing && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" /> Correct AI
            </button>
          )}
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Analyzing...' : analysis ? 'Re-run AI' : 'Run AI Analysis'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {!analysis ? (
        <p className="mt-4 text-sm text-slate-600">
          AI triage has not completed yet. Click "Run AI Analysis" to classify this complaint.
        </p>
      ) : editing ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Detected Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Detected Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Recommended Department</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">AI Summary</label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Recommended Next Action</label>
            <textarea
              rows={2}
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
            <button
              type="button"
              disabled={savingEdit}
              onClick={handleSaveCorrection}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" /> {savingEdit ? 'Saving...' : 'Save & Apply'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {analysis.analysis_status === 'FALLBACK' && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Fallback Classification Active</p>
                <p className="mt-0.5 text-amber-800">
                  {analysis.error_message || 'Rule-based fallback used while Gemini service was unavailable.'}
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">AI Category</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{analysis.detected_category}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Detected Urgency</p>
              <div className="mt-1">
                <PriorityBadge priority={analysis.detected_priority} />
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Suggested Dept</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{analysis.recommended_department}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Language</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{analysis.detected_language}</p>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">AI Summary</h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-800">{analysis.ai_summary}</p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recommended Next Action</h4>
            <p className="mt-1 rounded-lg border border-teal-100 bg-teal-50/70 p-3 text-sm text-teal-950">
              {analysis.recommended_action}
            </p>
          </div>

          {analysis.keywords && analysis.keywords.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Extracted Keywords</h4>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {analysis.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    #{kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Note: AI triage assists municipal prioritization and does not constitute independent field verification or automatic emergency dispatch.
          </p>
        </div>
      )}
    </section>
  );
}
