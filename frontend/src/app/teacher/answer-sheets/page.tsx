"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  listAnswerSheets,
  deleteAnswerSheet,
  fileViewUrl,
  AnswerSheet,
  ListAnswerSheetsParams,
} from "@/lib/answerSheetApi";

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  PROCESSING: "bg-blue-100 text-blue-800",
  PROCESSED: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-800",
};

const PAGE_SIZE = 15;

export default function TeacherAnswerSheetsPage() {
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);

  const [sheets, setSheets] = useState<AnswerSheet[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [filterExamId, setFilterExamId] = useState("");
  const [filterStudentId, setFilterStudentId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchSheets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: ListAnswerSheetsParams = {
        page,
        limit: PAGE_SIZE,
      };
      if (filterExamId.trim()) params.examId = filterExamId.trim();
      if (filterStudentId.trim()) params.studentId = filterStudentId.trim();
      if (filterStatus) params.uploadStatus = filterStatus;

      const res = await listAnswerSheets(params);
      if (res.success && res.data) {
        setSheets(res.data.answerSheets);
        setTotal(res.data.total);
        setTotalPages(res.data.totalPages);
      } else {
        setError(res.message ?? "Failed to load submissions.");
      }
    } catch {
      setError("Failed to load submissions.");
    } finally {
      setLoading(false);
    }
  }, [page, filterExamId, filterStudentId, filterStatus]);

  useEffect(() => {
    if (!authLoading) fetchSheets();
  }, [authLoading, fetchSheets]);

  async function handleDelete(id: string) {
    if (!confirm("Delete this submission? This cannot be undone.")) return;
    setDeletingId(id);
    try {
      const res = await deleteAnswerSheet(id);
      if (res.success) {
        setSheets((prev) => prev.filter((s) => s.id !== id));
        setTotal((t) => t - 1);
      } else {
        alert(res.message ?? "Delete failed.");
      }
    } catch {
      alert("Delete failed.");
    } finally {
      setDeletingId(null);
    }
  }

  function applyFilters() {
    setPage(1);
    fetchSheets();
  }

  const navItems = [
    { label: "Dashboard", href: "/teacher/dashboard" },
    { label: "Exams", href: "/teacher/exams" },
    { label: "Submissions", href: "/teacher/answer-sheets" },
    { label: "Profile", href: "/teacher/profile" },
  ];

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout title="Student Submissions" navItems={navItems}>
      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Exam ID
            </label>
            <input
              type="text"
              className="input-field text-sm"
              placeholder="Filter by exam ID"
              value={filterExamId}
              onChange={(e) => setFilterExamId(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Student ID
            </label>
            <input
              type="text"
              className="input-field text-sm"
              placeholder="Filter by student ID"
              value={filterStudentId}
              onChange={(e) => setFilterStudentId(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Status
            </label>
            <select
              className="input-field text-sm"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PROCESSING">Processing</option>
              <option value="PROCESSED">Processed</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={applyFilters}
              className="btn-primary text-sm w-full"
            >
              Apply Filters
            </button>
          </div>
        </div>
      </div>

      {/* Results summary */}
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-gray-500">
          {total} submission{total !== 1 ? "s" : ""} found
        </p>
        <button
          onClick={fetchSheets}
          disabled={loading}
          className="text-sm text-primary-600 hover:underline disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="text-center py-16 text-gray-500">Loading…</div>
      ) : sheets.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          No submissions found.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Student
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Exam
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  File
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Pages
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Status
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">
                  Uploaded
                </th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {sheets.map((sheet) => (
                <tr key={sheet.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">
                      {sheet.student?.fullName ?? "—"}
                    </p>
                    <p className="text-xs text-gray-400">
                      {sheet.student?.email ?? sheet.studentId}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/teacher/exams/${sheet.examId}`}
                      className="text-primary-600 hover:underline font-medium"
                    >
                      {sheet.exam?.title ?? sheet.examId}
                    </Link>
                    {sheet.exam?.academicYear && (
                      <p className="text-xs text-gray-400">
                        {sheet.exam.academicYear}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-gray-900 truncate max-w-[180px]">
                      {sheet.originalFilename}
                    </p>
                    <p className="text-xs text-gray-400">
                      {(Number(sheet.fileSizeBytes) / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {sheet.pageCount ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        STATUS_COLORS[sheet.uploadStatus] ?? "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {sheet.uploadStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                    {new Date(sheet.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <a
                      href={fileViewUrl(sheet.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-600 hover:underline text-xs font-medium"
                    >
                      View
                    </a>
                    <button
                      onClick={() => handleDelete(sheet.id)}
                      disabled={deletingId === sheet.id}
                      className="text-red-500 hover:text-red-700 text-xs font-medium disabled:opacity-40"
                    >
                      {deletingId === sheet.id ? "Deleting…" : "Delete"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1 || loading}
            className="btn-secondary text-sm disabled:opacity-40"
          >
            ← Previous
          </button>
          <span className="text-sm text-gray-500">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages || loading}
            className="btn-secondary text-sm disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}
    </DashboardLayout>
  );
}
