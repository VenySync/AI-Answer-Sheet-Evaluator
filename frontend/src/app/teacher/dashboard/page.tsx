"use client";

import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";

export default function TeacherDashboard() {
  const { user, loading } = useRequireAuth(["TEACHER", "ADMIN"]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout
      title="Teacher Dashboard"
      navItems={[
        { label: "Dashboard",   href: "/teacher/dashboard" },
        { label: "Exams",       href: "/teacher/exams" },
        { label: "Submissions", href: "/teacher/answer-sheets" },
        { label: "Reviews",     href: "/teacher/reviews" },
        { label: "Results",     href: "/teacher/results" },
        { label: "Profile",     href: "/teacher/profile" },
      ]}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="dashboard-card">
          <h3 className="text-lg font-semibold text-gray-900 mb-1">
            Hello, {user?.fullName}
          </h3>
          <p className="text-sm text-gray-500">
            Manage exams, review submissions, and approve AI marks here.
          </p>
        </div>

        {/* Phase 3 */}
        <div className="dashboard-card bg-blue-50 border-blue-200">
          <div className="text-3xl mb-2">📋</div>
          <h3 className="font-semibold text-gray-900">Manage Exams</h3>
          <p className="text-sm text-gray-500 mt-1">
            Create exams, questions, and marking schemes.
          </p>
          <p className="text-xs text-green-600 mt-3 font-medium">✓ Available Now</p>
          <Link href="/teacher/exams"
            className="text-xs text-primary-600 hover:underline font-medium block mt-1">
            Go to Exams →
          </Link>
        </div>

        {/* Phase 4 */}
        <div className="dashboard-card bg-indigo-50 border-indigo-200">
          <div className="text-3xl mb-2">📂</div>
          <h3 className="font-semibold text-gray-900">Student Submissions</h3>
          <p className="text-sm text-gray-500 mt-1">
            View and manage all student answer sheet uploads.
          </p>
          <p className="text-xs text-green-600 mt-3 font-medium">✓ Available Now</p>
          <Link href="/teacher/answer-sheets"
            className="text-xs text-primary-600 hover:underline font-medium block mt-1">
            View Submissions →
          </Link>
        </div>

        {/* Phase 7 — now live */}
        <div className="dashboard-card bg-green-50 border-green-200">
          <div className="text-3xl mb-2">✅</div>
          <h3 className="font-semibold text-gray-900">Review AI Marks</h3>
          <p className="text-sm text-gray-500 mt-1">
            Review AI-suggested marks, edit criteria, and approve or reject
            evaluations before they become official.
          </p>
          <p className="text-xs text-green-600 mt-3 font-medium">✓ Available Now</p>
          <Link href="/teacher/reviews"
            className="text-xs text-primary-600 hover:underline font-medium block mt-1">
            Go to Reviews →
          </Link>
        </div>

        {/* Phase 8 — now live */}
        <div className="dashboard-card bg-purple-50 border-purple-200">
          <div className="text-3xl mb-2">📢</div>
          <h3 className="font-semibold text-gray-900">Publish Results</h3>
          <p className="text-sm text-gray-500 mt-1">
            Publish approved marks so students can view their official results.
          </p>
          <p className="text-xs text-green-600 mt-3 font-medium">✓ Available Now</p>
          <Link href="/teacher/results"
            className="text-xs text-primary-600 hover:underline font-medium block mt-1">
            Go to Publication →
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
}
