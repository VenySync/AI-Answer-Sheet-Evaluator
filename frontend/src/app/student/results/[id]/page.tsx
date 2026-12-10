"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  getStudentResult,
  ResultDetail,
  PublishedQuestionMark,
  percentageColor,
} from "@/lib/resultsApi";

const navItems = [
  { label: "Dashboard",      href: "/student/dashboard" },
  { label: "My Exams",       href: "/student/exams" },
  { label: "My Submissions", href: "/student/answer-sheets" },
  { label: "My Results",     href: "/student/results" },
  { label: "Profile",        href: "/student/profile" },
];

export default function StudentResultDetailPage() {
  const { loading: authLoading } = useRequireAuth(["STUDENT"]);
  const params = useParams<{ id: string }>();
  const resultId = params.id;

  const [result, setResult] = useState<ResultDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    getStudentResult(resultId)
      .then((res) => {
        if (res.success && res.data) setResult(res.data);
        else setError(res.message ?? "Result not found.");
      })
      .catch(() => setError("Failed to load result."))
      .finally(() => setLoading(false));
  }, [authLoading, resultId]);

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  if (error || !result) {
    return (
      <DashboardLayout title="Result Detail" navItems={navItems}>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error ?? "Result not found."}
        </div>
        <Link href="/student/results" className="mt-4 inline-block text-sm text-primary-600 hover:underline">
          ← Back to results
        </Link>
      </DashboardLayout>
    );
  }

  const pct = result.percentage;

  return (
    <DashboardLayout title="Result Detail" navItems={navItems}>
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
        <Link href="/student/results" className="hover:text-primary-600">My Results</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">{result.exam.title}</span>
      </div>

      {/* Official published badge */}
      <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-4 py-2 mb-5 text-sm text-green-800 w-fit">
        <span>✅</span>
        <span>
          <strong>Officially Published Result</strong> ·{" "}
          {new Date(result.publishedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}
        </span>
      </div>

      {/* Exam + score header */}
      <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{result.exam.title}</h2>
            <p className="text-sm text-gray-500 mt-0.5 capitalize">
              {result.exam.language.toLowerCase()} · {result.exam.academicYear}
            </p>
          </div>
          <div className="text-right">
            <p className={`text-4xl font-bold ${percentageColor(pct)}`}>
              {pct.toFixed(1)}%
            </p>
            {result.grade && (
              <p className="text-lg font-semibold text-gray-700 mt-0.5">
                Grade: {result.grade}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-3 gap-4 text-center text-sm">
          <div>
            <p className="text-xl font-bold text-gray-900">
              {result.approvedMarks.toFixed(1)}
            </p>
            <p className="text-xs text-gray-500">Marks obtained</p>
          </div>
          <div>
            <p className="text-xl font-bold text-gray-900">
              {Number(result.maxMarks).toFixed(0)}
            </p>
            <p className="text-xs text-gray-500">Maximum marks</p>
          </div>
          <div>
            <p className="text-xl font-bold text-gray-900">
              {result.questionMarks.length}
            </p>
            <p className="text-xs text-gray-500">Question{result.questionMarks.length !== 1 ? "s" : ""}</p>
          </div>
        </div>
      </div>

      {/* Question-wise marks */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden mb-6">
        <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
          <h3 className="font-semibold text-gray-800 text-sm">Question-wise Marks</h3>
        </div>
        {result.questionMarks.length === 0 ? (
          <p className="p-5 text-sm text-gray-400 italic">No question breakdown available.</p>
        ) : (
          <table className="min-w-full divide-y divide-gray-100 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left font-medium text-gray-500">Q#</th>
                <th className="px-4 py-2 text-left font-medium text-gray-500">Question</th>
                <th className="px-4 py-2 text-right font-medium text-gray-500">Marks</th>
                <th className="px-4 py-2 text-right font-medium text-gray-500">Out of</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {result.questionMarks.map((q) => (
                <tr key={q.questionId} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 text-gray-500 font-medium">Q{q.questionNumber}</td>
                  <td className="px-4 py-2.5 text-gray-800">
                    {q.questionText.length > 90
                      ? q.questionText.slice(0, 90) + "…"
                      : q.questionText}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`font-semibold ${percentageColor(q.maxMarks > 0 ? (q.approvedMarks / q.maxMarks) * 100 : 0)}`}>
                      {q.approvedMarks.toFixed(1)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right text-gray-400">
                    {q.maxMarks.toFixed(0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Teacher feedback */}
      {result.studentFeedback && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <h3 className="font-semibold text-blue-800 text-sm mb-2">💬 Teacher Feedback</h3>
          <p className="text-sm text-blue-700 whitespace-pre-line">{result.studentFeedback}</p>
        </div>
      )}

      <div className="mt-2">
        <Link href="/student/results" className="text-sm text-primary-600 hover:underline">
          ← Back to all results
        </Link>
      </div>
    </DashboardLayout>
  );
}
