"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  listReviews,
  ReviewSummary,
  ReviewStatus,
  ListReviewsParams,
  REVIEW_STATUS_COLORS,
  REVIEW_STATUS_LABELS,
} from "@/lib/reviewApi";

const PAGE_SIZE = 15;

const navItems = [
  { label: "Dashboard",   href: "/teacher/dashboard" },
  { label: "Exams",       href: "/teacher/exams" },
  { label: "Submissions", href: "/teacher/answer-sheets" },
  { label: "Reviews",     href: "/teacher/reviews" },
  { label: "Profile",     href: "/teacher/profile" },
];

export default function TeacherReviewsPage() {
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);

  const [reviews, setReviews]       = useState<ReviewSummary[]>([]);
  const [total, setTotal]           = useState(0);
  const [page, setPage]             = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterStatus, setFilterStatus] = useState<ReviewStatus | "">("");
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);

  // Count by status for the summary cards
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, revision: 0 });

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: ListReviewsParams = { page, limit: PAGE_SIZE };
      if (filterStatus) params.status = filterStatus;
      const res = await listReviews(params);
      if (res.success && res.data) {
        setReviews(res.data.reviews);
        setTotal(res.data.total);
        setTotalPages(res.data.totalPages);
      } else {
        setError(res.message ?? "Failed to load reviews.");
      }
    } catch {
      setError("Failed to load reviews.");
    } finally {
      setLoading(false);
    }
  }, [page, filterStatus]);

  // Fetch counts separately (unfiltered)
  const fetchCounts = useCallback(async () => {
    try {
      const [pending, approved, rejected, revision] = await Promise.all([
        listReviews({ status: "PENDING_REVIEW", limit: 1 }),
        listReviews({ status: "APPROVED",       limit: 1 }),
        listReviews({ status: "REJECTED",       limit: 1 }),
        listReviews({ status: "NEEDS_REVISION", limit: 1 }),
      ]);
      setCounts({
        pending:  pending.data?.total  ?? 0,
        approved: approved.data?.total ?? 0,
        rejected: rejected.data?.total ?? 0,
        revision: revision.data?.total ?? 0,
      });
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!authLoading) { fetchReviews(); fetchCounts(); }
  }, [authLoading, fetchReviews, fetchCounts]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout title="Pending Reviews" navItems={navItems}>

      {/* ── Disclaimer ──────────────────────────────────────────────────── */}
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg p-3 mb-5 text-sm text-amber-900">
        <span className="text-lg flex-shrink-0">⚠️</span>
        <p>
          <strong>AI-generated marks are provisional.</strong>{" "}
          Only teacher-approved marks can become official results.
        </p>
      </div>

      {/* ── Summary cards ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Pending Review", count: counts.pending,  status: "PENDING_REVIEW" as ReviewStatus, color: "border-yellow-300 bg-yellow-50" },
          { label: "Approved",       count: counts.approved, status: "APPROVED"        as ReviewStatus, color: "border-green-300 bg-green-50" },
          { label: "Rejected",       count: counts.rejected, status: "REJECTED"        as ReviewStatus, color: "border-red-300 bg-red-50" },
          { label: "Needs Revision", count: counts.revision, status: "NEEDS_REVISION"  as ReviewStatus, color: "border-orange-300 bg-orange-50" },
        ].map((card) => (
          <button
            key={card.status}
            onClick={() => { setFilterStatus(filterStatus === card.status ? "" : card.status); setPage(1); }}
            className={`rounded-lg border-2 p-3 text-left transition-all ${card.color} ${
              filterStatus === card.status ? "ring-2 ring-offset-1 ring-primary-400" : "hover:opacity-90"
            }`}
          >
            <p className="text-2xl font-bold text-gray-900">{card.count}</p>
            <p className="text-xs text-gray-600 mt-0.5">{card.label}</p>
          </button>
        ))}
      </div>

      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {filterStatus && (
            <button onClick={() => { setFilterStatus(""); setPage(1); }}
              className="text-xs text-gray-500 hover:text-gray-700 underline">
              Clear filter ×
            </button>
          )}
          <p className="text-sm text-gray-500">{total} review{total !== 1 ? "s" : ""}</p>
        </div>
        <button onClick={fetchReviews} disabled={loading}
          className="text-sm text-primary-600 hover:underline disabled:opacity-50">
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>
      )}

      {/* ── Table ───────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading…</div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-3">📋</p>
          <p className="font-medium">No reviews found.</p>
          {!filterStatus && (
            <p className="text-sm mt-1">
              Reviews are created automatically when an AI evaluation completes.
            </p>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Student</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Exam</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">AI Marks</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Approved</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Submitted</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {reviews.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{r.student.fullName}</p>
                    <p className="text-xs text-gray-400">{r.student.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-gray-900">{r.exam.title}</p>
                    <p className="text-xs text-gray-400">{r.exam.academicYear}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-medium">
                    {r.totalAiMarks.toFixed(1)}
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-medium">
                    {r.totalApprovedMarks !== null
                      ? <span className="text-green-700">{r.totalApprovedMarks.toFixed(1)}</span>
                      : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${REVIEW_STATUS_COLORS[r.status]}`}>
                      {REVIEW_STATUS_LABELS[r.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-400 whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/teacher/reviews/${r.id}`}
                      className="text-primary-600 hover:underline text-xs font-medium">
                      {r.status === "PENDING_REVIEW" ? "Review →" : "View →"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Pagination ──────────────────────────────────────────────────── */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1 || loading}
            className="btn-secondary text-sm disabled:opacity-40">← Previous</button>
          <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
          <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages || loading}
            className="btn-secondary text-sm disabled:opacity-40">Next →</button>
        </div>
      )}
    </DashboardLayout>
  );
}
