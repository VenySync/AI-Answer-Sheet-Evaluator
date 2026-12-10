"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  listPendingPublication,
  listAllResults,
  publishResult,
  withdrawResult,
  updateFeedback,
  PendingPublication,
  AllResultSummary,
  RESULT_STATUS_COLORS,
  percentageColor,
} from "@/lib/resultsApi";

const PAGE_SIZE = 15;

const navItems = [
  { label: "Dashboard",   href: "/teacher/dashboard" },
  { label: "Exams",       href: "/teacher/exams" },
  { label: "Submissions", href: "/teacher/answer-sheets" },
  { label: "Reviews",     href: "/teacher/reviews" },
  { label: "Results",     href: "/teacher/results" },
  { label: "Profile",     href: "/teacher/profile" },
];

type Tab = "pending" | "published";

export default function TeacherResultsPage() {
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);

  const [tab, setTab]           = useState<Tab>("pending");
  const [pending, setPending]   = useState<PendingPublication[]>([]);
  const [published, setPublished] = useState<AllResultSummary[]>([]);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [pubTotal, setPubTotal] = useState(0);
  const [page, setPage]         = useState(1);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);

  // Publish modal state
  const [publishing, setPublishing]   = useState<string | null>(null); // reviewId
  const [pubFeedback, setPubFeedback] = useState("");
  const [pubGrade, setPubGrade]       = useState("");
  const [pubLoading, setPubLoading]   = useState(false);
  const [pubError, setPubError]       = useState<string | null>(null);

  // Withdraw modal state
  const [withdrawing, setWithdrawing]     = useState<string | null>(null); // resultId
  const [withdrawReason, setWithdrawReason] = useState("");
  const [wdLoading, setWdLoading]         = useState(false);
  const [wdError, setWdError]             = useState<string | null>(null);

  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const fetchPending = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await listPendingPublication({ page, limit: PAGE_SIZE });
      if (res.success && res.data) { setPending(res.data.pending); setPendingTotal(res.data.total); }
    } catch { setError("Failed to load pending results."); }
    finally { setLoading(false); }
  }, [page]);

  const fetchPublished = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await listAllResults({ page, limit: PAGE_SIZE });
      if (res.success && res.data) { setPublished(res.data.results); setPubTotal(res.data.total); }
    } catch { setError("Failed to load published results."); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => {
    if (authLoading) return;
    if (tab === "pending") fetchPending();
    else fetchPublished();
  }, [authLoading, tab, fetchPending, fetchPublished]);

  async function handlePublish() {
    if (!publishing) return;
    setPubLoading(true); setPubError(null);
    try {
      await publishResult(publishing, pubFeedback || undefined, pubGrade || undefined);
      setPublishing(null); setPubFeedback(""); setPubGrade("");
      setActionMsg("Result published successfully.");
      fetchPending(); fetchPublished();
      setTimeout(() => setActionMsg(null), 4000);
    } catch (e: unknown) {
      setPubError(e instanceof Error ? e.message : "Publication failed.");
    } finally { setPubLoading(false); }
  }

  async function handleWithdraw() {
    if (!withdrawing || !withdrawReason.trim()) { setWdError("Reason is required."); return; }
    setWdLoading(true); setWdError(null);
    try {
      await withdrawResult(withdrawing, withdrawReason);
      setWithdrawing(null); setWithdrawReason("");
      setActionMsg("Result withdrawn.");
      fetchPublished();
      setTimeout(() => setActionMsg(null), 4000);
    } catch (e: unknown) {
      setWdError(e instanceof Error ? e.message : "Withdrawal failed.");
    } finally { setWdLoading(false); }
  }

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
    </div>;
  }

  return (
    <DashboardLayout title="Results Publication" navItems={navItems}>
      {/* Disclaimer */}
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg p-3 mb-5 text-sm text-amber-900">
        <span className="text-lg flex-shrink-0">⚠️</span>
        <p>
          <strong>AI-generated marks are provisional.</strong>{" "}
          Only teacher-approved marks can become official results.
          Published results are immediately visible to students.
        </p>
      </div>

      {actionMsg && (
        <div className="bg-green-50 border border-green-200 text-green-700 rounded-lg p-3 mb-4 text-sm">
          ✓ {actionMsg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 mb-5">
        {([["pending", `Pending (${pendingTotal})`], ["published", `Published (${pubTotal})`]] as const).map(([t, label]) => (
          <button key={t} onClick={() => { setTab(t); setPage(1); }}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              tab === t ? "bg-white border border-b-white border-gray-200 text-primary-600 -mb-px" : "text-gray-500 hover:text-gray-700"
            }`}>
            {label}
          </button>
        ))}
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>}

      {/* ── Pending tab ─────────────────────────────────────────────────── */}
      {tab === "pending" && (
        loading ? <div className="text-center py-16 text-gray-400">Loading…</div> :
        pending.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">🎉</p>
            <p className="font-medium">No results waiting for publication.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Student</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Exam</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Approved Marks</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Reviewed By</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Reviewed</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {pending.map((p) => (
                  <tr key={p.reviewId} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{p.student.fullName}</p>
                      <p className="text-xs text-gray-400">{p.student.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-gray-900">{p.exam.title}</p>
                      <p className="text-xs text-gray-400">{p.exam.academicYear}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-green-700">
                        {p.totalApprovedMarks.toFixed(1)}/{Number(p.exam.maxMarks).toFixed(0)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {p.reviewedBy?.fullName ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400">
                      {p.reviewedAt ? new Date(p.reviewedAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => { setPublishing(p.reviewId); setPubFeedback(""); setPubGrade(""); setPubError(null); }}
                        className="text-xs font-medium text-primary-600 hover:underline">
                        Publish →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* ── Published tab ───────────────────────────────────────────────── */}
      {tab === "published" && (
        loading ? <div className="text-center py-16 text-gray-400">Loading…</div> :
        published.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No published results yet.</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Student</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Exam</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Score</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Grade</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Published</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {published.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{r.student.fullName}</p>
                      <p className="text-xs text-gray-400">{r.student.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-gray-900">{r.exam.title}</p>
                      <p className="text-xs text-gray-400">{r.exam.academicYear}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-semibold ${percentageColor(r.percentage)}`}>
                        {r.approvedMarks.toFixed(1)}/{r.maxMarks.toFixed(0)} ({r.percentage.toFixed(1)}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{r.grade ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${RESULT_STATUS_COLORS[r.status]}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400">
                      {new Date(r.publishedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {r.status === "PUBLISHED" && (
                        <button onClick={() => { setWithdrawing(r.id); setWithdrawReason(""); setWdError(null); }}
                          className="text-xs text-red-500 hover:underline">
                          Withdraw
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* ── Publish modal ───────────────────────────────────────────────── */}
      {publishing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Publish Result</h3>
              <button onClick={() => setPublishing(null)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              This result will be <strong>immediately visible to the student</strong> after publication.
              AI-generated marks have already been reviewed and approved.
            </p>
            <div className="space-y-3 mb-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Student feedback (optional)</label>
                <textarea className="input-field text-sm w-full" rows={3}
                  placeholder="Add a note visible to the student…"
                  value={pubFeedback} onChange={(e) => setPubFeedback(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Grade (optional)</label>
                <input type="text" className="input-field text-sm w-full" placeholder="e.g. A, B+, Merit…"
                  value={pubGrade} onChange={(e) => setPubGrade(e.target.value)} maxLength={20} />
                <p className="text-xs text-gray-400 mt-1">Leave blank if no grading scale is configured.</p>
              </div>
            </div>
            {pubError && <p className="text-xs text-red-500 mb-3">{pubError}</p>}
            <div className="flex gap-3 justify-end">
              <button onClick={() => setPublishing(null)} className="btn-secondary text-sm">Cancel</button>
              <button onClick={handlePublish} disabled={pubLoading}
                className="btn-primary text-sm disabled:opacity-50">
                {pubLoading ? "Publishing…" : "Confirm Publication"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Withdraw modal ──────────────────────────────────────────────── */}
      {withdrawing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Withdraw Result</h3>
              <button onClick={() => setWithdrawing(null)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-sm text-red-700">
              Withdrawing this result will <strong>immediately hide it from the student</strong>.
              The audit record is preserved.
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reason <span className="text-red-500">*</span>
              </label>
              <textarea className="input-field text-sm w-full" rows={3}
                placeholder="Explain why this result is being withdrawn…"
                value={withdrawReason} onChange={(e) => { setWithdrawReason(e.target.value); setWdError(null); }} />
              {wdError && <p className="text-xs text-red-500 mt-1">{wdError}</p>}
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setWithdrawing(null)} className="btn-secondary text-sm">Cancel</button>
              <button onClick={handleWithdraw} disabled={wdLoading}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium disabled:opacity-50">
                {wdLoading ? "Withdrawing…" : "Confirm Withdrawal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
