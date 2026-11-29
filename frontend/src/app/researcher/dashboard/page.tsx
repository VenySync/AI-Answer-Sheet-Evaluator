"use client";

import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";

export default function ResearcherDashboard() {
  const { user, loading } = useRequireAuth(["RESEARCHER"]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout
      title="Researcher Dashboard"
      navItems={[
        { label: "Dashboard", href: "/researcher/dashboard" },
        { label: "Experiments", href: "/researcher/experiments" },
        { label: "Metrics", href: "/researcher/metrics" },
        { label: "Profile", href: "/researcher/profile" },
      ]}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="dashboard-card">
          <h3 className="text-lg font-semibold text-gray-900 mb-1">
            Hello, {user?.fullName}
          </h3>
          <p className="text-sm text-gray-500">
            OCR model comparison, evaluation metrics and experiment tracking.
          </p>
        </div>

        <div className="dashboard-card bg-purple-50 border-purple-200">
          <div className="text-3xl mb-2">🔬</div>
          <h3 className="font-semibold text-gray-900">Model Comparison</h3>
          <p className="text-sm text-gray-500 mt-1">
            Compare PaddleOCR vs TrOCR. Measure CER, WER across languages.
          </p>
          <p className="text-xs text-purple-600 mt-3 font-medium">Available in Phase 9</p>
        </div>

        <div className="dashboard-card bg-pink-50 border-pink-200">
          <div className="text-3xl mb-2">📈</div>
          <h3 className="font-semibold text-gray-900">Evaluation Metrics</h3>
          <p className="text-sm text-gray-500 mt-1">
            MAE, QWK, AI vs Teacher agreement analysis.
          </p>
          <p className="text-xs text-pink-600 mt-3 font-medium">Available in Phase 9</p>
        </div>
      </div>
    </DashboardLayout>
  );
}
