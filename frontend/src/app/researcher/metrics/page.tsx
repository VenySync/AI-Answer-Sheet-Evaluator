"use client";

import { useEffect, useState, useCallback } from "react";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  getEvaluationMetrics,
  getProcessingPerformance,
  EvaluationMetrics,
  ProcessingPerformance,
  evaluationCsvUrl,
  fmt,
  fmtMs,
} from "@/lib/researchApi";

const navItems = [
  { label: "Dashboard",    href: "/researcher/dashboard" },
  { label: "OCR Metrics",  href: "/researcher/ocr-metrics" },
  { label: "AI Metrics",   href: "/researcher/metrics" },
  { label: "Ground Truth", href: "/researcher/ground-truth" },
  { label: "Profile",      href: "/researcher/profile" },
];

export default function AiMetricsPage() {
  const { loading: authLoading } = useRequireAuth(["RESEARCHER", "ADMIN"]);
  const [evalData, setEvalData]   = useState<EvaluationMetrics | null>(null);
  const [perfData, setPerfData]   = useState<ProcessingPerformance | null>(null);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [language, setLanguage]   = useState("");
  const [from, setFrom]           = useState("");
  const [to, setTo]               = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const filters = {
        language: (language as "ENGLISH"|"TAMIL"|"SINHALA") || undefined,
        from: from || undefined,
        to: to || undefined,
      };
      const [er, pr] = await Promise.all([
        getEvaluationMetrics(filters),
        getProcessingPerformance(filters),
      ]);
      if (er.success && er.data) setEvalData(er.data);
      else setError(er.message ?? "Failed.");
      if (pr.success && pr.data) setPerfData(pr.data);
    } catch { setError("Failed to load metrics."); }
    finally { setLoading(false); }
  }, [language, from, to]);

  useEffect(() => { if (!authLoading) fetchData(); }, [authLoading, fetchData]);

  if (authLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
    </div>
  );

  return (
    <DashboardLayout title="AI Evaluation Metrics" navItems={navItems}>
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <h2 className="text-lg font-semibold text-gray-900">AI Evaluation Performance</h2>
        <a href={evaluationCsvUrl()} className="btn-secondary text-xs" download>↓ Export CSV</a>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">From</label>
          <input type="date" className="input-field text-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">To</label>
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
          <button onClick={fetchData} disabled={loading} className="btn-primary text-sm w-full disabled:opacity-50">Apply</button>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>}

      {loading ? <div className="text-center py-16 text-gray-400">Loading…</div> : evalData && (
        <>
          {/* Disclaimer */}
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-5 text-sm text-amber-800">
            <span className="text-lg flex-shrink-0">ℹ️</span>
            <p>{evalData.disclaimer}</p>
          </div>

          {/* Sample note */}
          <div className="text-xs text-gray-500 mb-4 italic">{evalData.sampleNote}</div>

          {/* Overall metrics */}
          <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
            <h3 className="font-semibold text-gray-800 text-sm mb-3">Overall Metrics</h3>
            <MetricsGrid metrics={evalData.overall} />
          </div>

          {/* By-language breakdown */}
          {Object.keys(evalData.byLanguage).length > 0 && (
            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden mb-6">
              <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
                <h3 className="font-semibold text-gray-800 text-sm">By Language</h3>
              </div>
              <div className="divide-y divide-gray-100">
                {Object.entries(evalData.byLanguage).map(([lang, m]) => (
                  <div key={lang} className="px-5 py-4">
                    <p className="text-sm font-semibold text-gray-700 mb-2 capitalize">
                      {lang.toLowerCase()}
                      <span className="ml-2 text-xs font-normal text-gray-400">({m.sampleCount} samples)</span>
                    </p>
                    <MetricsGrid metrics={m} compact />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Processing performance */}
          {perfData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <PerformanceCard title="OCR Processing" stats={perfData.ocr} failures={perfData.failures.ocrFailures} />
              <PerformanceCard title="NLP Evaluation" stats={perfData.evaluation} failures={perfData.failures.evaluationFailures} />
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}

function MetricsGrid({ metrics, compact = false }: { metrics: import("@/lib/researchApi").ScoreMetrics; compact?: boolean }) {
  const items = [
    { label: "Samples", value: String(metrics.sampleCount), raw: true },
    { label: "MAE",     value: fmt(metrics.mae, 4),     isMetric: true },
    { label: "RMSE",    value: fmt(metrics.rmse, 4),    isMetric: true },
    { label: "Norm. MAE", value: fmt(metrics.normalisedMae, 4), isMetric: true },
    { label: "Avg AI Marks",      value: fmt(metrics.meanAiMarks, 2),      raw: true },
    { label: "Avg Teacher Marks", value: fmt(metrics.meanTeacherMarks, 2), raw: true },
    { label: "Teacher Mod. Rate", value: metrics.teacherModificationRate !== null ? `${(metrics.teacherModificationRate * 100).toFixed(1)}%` : "N/A", raw: true },
  ];

  return (
    <div className={`grid gap-3 ${compact ? "grid-cols-4 sm:grid-cols-7" : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7"}`}>
      {items.map((item) => (
        <div key={item.label} className={`text-center p-2 rounded-lg ${compact ? "" : "bg-gray-50"}`}>
          <p className={`font-bold text-gray-900 ${compact ? "text-sm" : "text-lg"} ${
            item.value === "N/A" ? "text-gray-400" : ""
          }`}>
            {item.value}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">{item.label}</p>
        </div>
      ))}
    </div>
  );
}

function PerformanceCard({
  title, stats, failures,
}: {
  title: string;
  stats: import("@/lib/researchApi").ProcessingTimeStats;
  failures: number;
}) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <h3 className="font-semibold text-gray-800 text-sm mb-3">{title}</h3>
      {stats.sampleCount === 0 ? (
        <p className="text-sm text-gray-400 italic">No data yet.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { label: "Avg", value: fmtMs(stats.avgMs) },
            { label: "P95", value: fmtMs(stats.p95Ms) },
            { label: "Max", value: fmtMs(stats.maxMs) },
          ].map((s) => (
            <div key={s.label} className="bg-gray-50 rounded p-2">
              <p className="text-sm font-bold text-gray-900">{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          ))}
        </div>
      )}
      {failures > 0 && (
        <p className="text-xs text-red-500 mt-2">{failures} failure{failures !== 1 ? "s" : ""}</p>
      )}
    </div>
  );
}
