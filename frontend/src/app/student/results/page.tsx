"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  listStudentResults,
  ResultSummary,
  percentageColor,
} from "@/lib/resultsApi";

const PAGE_SIZE = 15;

const navItems = [
  { label: "Dashboard",      href: "/student/dashboard" },
  { label: "My Exams",       href: "/student/exams" },
  { label: "My Submissions", href: "/student/answer-sheets" },
  { label: "My Results",     href: "/student/results" },
  { label: "Profile",        href: "/student/profile" },
];

export default function StudentResultsPage() {
  const { loading: authLoading } = useRequireAuth(["STUDENT"]);

  const [results, setResults]       = useState<ResultSummary[]>([]);
  const [total, setTotal]           = useState(0);
  const [page, setPage]             = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch]         = useState("");
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState<string | null>(null);

  const fetchResults = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listStudentResults({ page, limit: PAGE_SIZE, search: search || undefined });
      if (res.success && res.data) {
        setResults(res.data.results);
        setTotal(res.data.total);
        setTotalPages(res.data.totalPages);
      } else {
        setError(res.message ?? "Failed to load results.");
      }
    } catch {
      setError("Failed to load results.");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    if (!authLoading) fetchResults();
  }, [authLoading, fetchResults]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout title="My Results" navItems={navItems}>
      {/* Official published notice */}
      <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-lg p-3 mb-5 text-sm text-green-800">
        <span className="text-lg flex-shrink-0">✅</span>
        <p>
          Results shown here are <strong>officially published</strong> by your teacher.
          Only teacher-approved marks are displayed.
        </p>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3 mb-4">
        <input
          type="text"
          placeholder="Search by exam name…"
          className="input-field text-sm flex-1"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
        <button onClick={fetchResults} disabled={loading}
          className="btn-secondary text-sm disabled:opacity-50">
          Search
        </button>
      </div>

      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-gray-500">{total} result{total !== 1 ? "s" : ""}</p>
        <button onClick={fetchResults} disabled={loading}
          className="text-sm text-primary-600 hover:underline disabled:opacity-50">
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading…</div>
      ) : results.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-5xl mb-3">📊</p>
          <p className="font-medium text-gray-600">No published results yet.</p>
          <p className="text-sm mt-1">
            Results will appear here after your teacher reviews and publishes them.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Exam</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Year</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Marks</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Score</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Grade</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Published</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{r.exam.title}</p>
                      <p className="text-xs text-gray-400 capitalize">{r.exam.language.toLowerCase()}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{r.exam.academicYear}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {r.approvedMarks.toFixed(1)}/{Number(r.maxMarks).toFixed(0)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-bold ${percentageColor(r.percentage)}`}>
                        {r.percentage.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700 font-medium">
                      {r.grade ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400">
                      {new Date(r.publishedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/student/results/${r.id}`}
                        className="text-primary-600 hover:underline text-xs font-medium">
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1 || loading}
                className="btn-secondary text-sm disabled:opacity-40">← Previous</button>
              <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages || loading}
                className="btn-secondary text-sm disabled:opacity-40">Next →</button>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}
