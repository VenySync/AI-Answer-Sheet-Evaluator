"use client";

import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";

export default function StudentDashboard() {
  const { user, loading } = useRequireAuth(["STUDENT"]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout
      title="Student Dashboard"
      navItems={[
        { label: "Dashboard",      href: "/student/dashboard" },
        { label: "My Exams",       href: "/student/exams" },
        { label: "My Submissions", href: "/student/answer-sheets" },
        { label: "My Results",     href: "/student/results" },
        { label: "Profile",        href: "/student/profile" },
      ]}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="dashboard-card">
          <h3 className="text-lg font-semibold text-gray-900 mb-1">
            Welcome, {user?.fullName}!
          </h3>
          <p className="text-sm text-gray-500">
            Submit answer sheets and track your results here.
          </p>
        </div>

        {/* Phase 4 — live */}
        <div className="dashboard-card bg-blue-50 border-blue-200">
          <div className="text-3xl mb-2">📄</div>
          <h3 className="font-semibold text-gray-900">Submit Answer Sheet</h3>
          <p className="text-sm text-gray-500 mt-1">
            Upload your handwritten answer sheet (PDF, JPG, or PNG) for AI
            evaluation.
          </p>
          <p className="text-xs text-green-600 mt-3 font-medium">✓ Available Now</p>
          <div className="flex gap-3 mt-2">
            <Link href="/student/answer-sheets/upload"
              className="text-xs text-primary-600 hover:underline font-medium">
              Upload →
            </Link>
            <Link href="/student/answer-sheets"
              className="text-xs text-primary-600 hover:underline font-medium">
              My Submissions →
            </Link>
          </div>
        </div>

        {/* Phase 8 — now live */}
        <div className="dashboard-card bg-green-50 border-green-200">
          <div className="text-3xl mb-2">📊</div>
          <h3 className="font-semibold text-gray-900">View Results</h3>
          <p className="text-sm text-gray-500 mt-1">
            Check your officially published marks and teacher feedback.
          </p>
          <p className="text-xs text-green-600 mt-3 font-medium">✓ Available Now</p>
          <Link href="/student/results"
            className="text-xs text-primary-600 hover:underline font-medium block mt-1">
            My Results →
          </Link>
        </div>
      </div>

      <div className="mt-6 dashboard-card">
        <h3 className="font-semibold text-gray-800 mb-2">Account Information</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-gray-500">Email</dt>
          <dd className="text-gray-900">{user?.email}</dd>
          <dt className="text-gray-500">Preferred Language</dt>
          <dd className="text-gray-900">{user?.preferredLanguage}</dd>
          <dt className="text-gray-500">Account Status</dt>
          <dd className="text-green-600 font-medium">Active</dd>
        </dl>
      </div>
    </DashboardLayout>
  );
}
