"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  getResearchSummary,
  DashboardSummary,
  evaluationCsvUrl,
  ocrCsvUrl,
} from "@/lib/researchApi";

const navItems = [
  { label: "Dashboard",    href: "/researcher/dashboard" },
  { label: "OCR Metrics",  href: "/researcher/ocr-metrics" },
  { label: "AI Metrics",   href: "/researcher/metrics" },
  { label: "Ground Truth", href: "/researcher/ground-truth" },
  { label: "Profile",      href: "/researcher/profile" },
];

export default function ResearcherDashboard() {
  const { user, loading: authLoading } = useRequireAuth(["RESEARCHER", "ADMIN"]);

  const [summary, setSummary]   = useState<DashboardSummary | null>(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [from, setFrom]         = useState("");
  const [to, setTo]             = useState("");
  const [language, setLanguage] = useState("");

  const fetchSummary = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await getResearchSummary({
        from: from || undefined,
        to:   to   || undefined,
        language: (language as "ENGLISH" | "TAMIL" | "SINHALA") || undefined,
      });
      if (res.success && res.data) setSummary(res.data);
      else setError(res.message ?? "Failed to load summary.");
    } catch { setError("Failed to load summary."); }
    finally { setLoading(false); }
  }, [from, to, language]);

  useEffect(() => { if (!authLoading) fetchSummary(); }, [authLoading, fetchSummary]);

  if (authLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
    </div>
  );

  return (
    <DashboardLayout title="Research Dashboard" navItems={navItems}>
      {/* Header */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">System Overview</h2>
          <p className="text-sm text-gray-500">Hello, {user?.fullName}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <a href={evaluationCsvUrl()} className="btn-secondary text-xs" download>
            ↓ Evaluation CSV
          </a>
          <a href={ocrCsvUrl()} className="btn-secondary text-xs" download>
            ↓ OCR CSV
          </a>
          <button onClick={fetchSummary} disabled={loading}
            className="btn-secondary text-xs disabled:opacity-50">
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">From date</label>
          <input type="date" className="input-field text-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">To date</label>
          <input type="date" className="input-field text-sm" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Language</label>
          <select className="input-field text-sm" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">All languages</option>
            <option value="ENGLISH">English</option>
            <option value="TAMIL">Tamil</option>
            <option value="SINHALA">Sinhala</option>
          </select>
        </div>
        <div className="flex items-end">
          <button onClick={fetchSummary} disabled={loading} className="btn-primary text-sm w-full disabled:opacity-50">
            Apply
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading…</div>
      ) : summary && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
            {[
              { label: "Total Sheets",    value: summary.sheets.total,                    color: "bg-blue-50 border-blue-200" },
              { label: "Processed",       value: summary.sheets.processed,                color: "bg-green-50 border-green-200" },
              { label: "OCR Pages",       value: summary.pages.total,                     color: "bg-indigo-50 border-indigo-200" },
              { label: "Evaluations",     value: summary.evaluation.completed,            color: "bg-purple-50 border-purple-200" },
              { label: "Reviews Approved",value: summary.review.approved,                 color: "bg-yellow-50 border-yellow-200" },
              { label: "Published",       value: summary.publication.total,               color: "bg-teal-50 border-teal-200" },
            ].map((card) => (
              <div key={card.label} className={`rounded-lg border p-3 text-center ${card.color}`}>
                <p className="text-2xl font-bold text-gray-900">{card.value}</p>
                <p className="text-xs text-gray-600 mt-0.5">{card.label}</p>
              </div>
            ))}
          </div>

          {/* Rate cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <RateCard
              title="OCR Processing Rate"
              value={summary.sheets.processingRate}
              subtitle={`${summary.sheets.processed} / ${summary.sheets.total} sheets`}
              failed={summary.sheets.failed}
              failLabel="failed sheets"
            />
            <RateCard
              title="Evaluation Completion Rate"
              value={summary.evaluation.completionRate}
              subtitle={`${summary.evaluation.completed} / ${summary.evaluation.total} evaluated`}
            />
            <RateCard
              title="Review Approval Rate"
              value={summary.review.approvalRate}
              subtitle={`${summary.review.approved} approved / ${summary.review.rejected} rejected`}
            />
          </div>

          {/* Language distribution */}
          <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
            <h3 className="font-semibold text-gray-800 text-sm mb-3">Language Distribution (by exams)</h3>
            {summary.languageDistribution.length === 0 ? (
              <p className="text-sm text-gray-400 italic">No data yet.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {summary.languageDistribution.map((l) => (
                  <div key={l.language} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                    <span className="text-sm font-medium text-gray-900 capitalize">{l.language.toLowerCase()}</span>
                    <span className="text-xs text-gray-400">{l.examCount} exam{l.examCount !== 1 ? "s" : ""}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ground truth notice */}
          <div className={`flex items-start gap-3 rounded-lg border p-4 mb-6 text-sm ${
            summary.groundTruth.availablePages > 0
              ? "bg-green-50 border-green-200 text-green-800"
              : "bg-amber-50 border-amber-200 text-amber-800"
          }`}>
            <span className="text-lg flex-shrink-0">
              {summary.groundTruth.availablePages > 0 ? "✓" : "⚠️"}
            </span>
            <div>
              <p className="font-medium">Ground Truth Data</p>
              <p className="mt-0.5">{summary.groundTruth.note}</p>
              {summary.groundTruth.availablePages === 0 && (
                <Link href="/researcher/ground-truth" className="text-xs underline mt-1 inline-block">
                  Add ground truth →
                </Link>
              )}
            </div>
          </div>

          {/* Quick links to detailed metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { title: "OCR Metrics", desc: "CER, WER, engine performance, processing times", href: "/researcher/ocr-metrics", icon: "🔍" },
              { title: "AI Evaluation Metrics", desc: "MAE, RMSE, teacher modification rate", href: "/researcher/metrics", icon: "📊" },
              { title: "Ground Truth", desc: "Manage verified transcriptions for CER/WER", href: "/researcher/ground-truth", icon: "✍️" },
            ].map((card) => (
              <Link key={card.href} href={card.href}
                className="dashboard-card bg-purple-50 border-purple-200 hover:bg-purple-100 transition-colors block">
                <div className="text-3xl mb-2">{card.icon}</div>
                <h3 className="font-semibold text-gray-900">{card.title}</h3>
                <p className="text-xs text-gray-500 mt-1">{card.desc}</p>
                <p className="text-xs text-primary-600 font-medium mt-2">View →</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </DashboardLayout>
  );
}

function RateCard({ title, value, subtitle, failed, failLabel }:
  { title: string; value: number | null; subtitle: string; failed?: number; failLabel?: string }) {
  const color = value === null ? "text-gray-400" : value >= 80 ? "text-green-700" : value >= 50 ? "text-yellow-700" : "text-red-600";
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <p className="text-xs text-gray-500 font-medium uppercase tracking-wide mb-2">{title}</p>
      <p className={`text-3xl font-bold ${color}`}>
        {value !== null ? `${value.toFixed(1)}%` : "N/A"}
      </p>
      <p className="text-xs text-gray-400 mt-1">{subtitle}</p>
      {failed !== undefined && failed > 0 && (
        <p className="text-xs text-red-500 mt-0.5">{failed} {failLabel}</p>
      )}
    </div>
  );
}
