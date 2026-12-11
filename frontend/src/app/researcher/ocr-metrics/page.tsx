"use client";

import { useEffect, useState, useCallback } from "react";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  getOcrMetrics,
  OcrMetrics,
  ocrCsvUrl,
  fmt,
  fmtMs,
  errorRateColor,
} from "@/lib/researchApi";

const navItems = [
  { label: "Dashboard",    href: "/researcher/dashboard" },
  { label: "OCR Metrics",  href: "/researcher/ocr-metrics" },
  { label: "AI Metrics",   href: "/researcher/metrics" },
  { label: "Ground Truth", href: "/researcher/ground-truth" },
  { label: "Profile",      href: "/researcher/profile" },
];

export default function OcrMetricsPage() {
  const { loading: authLoading } = useRequireAuth(["RESEARCHER", "ADMIN"]);
  const [data, setData]   = useState<OcrMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [language, setLanguage] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await getOcrMetrics({ language: (language as "ENGLISH"|"TAMIL"|"SINHALA") || undefined });
      if (res.success && res.data) setData(res.data);
      else setError(res.message ?? "Failed to load OCR metrics.");
    } catch { setError("Failed to load OCR metrics."); }
    finally { setLoading(false); }
  }, [language]);

  useEffect(() => { if (!authLoading) fetchData(); }, [authLoading, fetchData]);

  if (authLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
    </div>
  );

  return (
    <DashboardLayout title="OCR Metrics" navItems={navItems}>
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <h2 className="text-lg font-semibold text-gray-900">OCR Performance Metrics</h2>
        <a href={ocrCsvUrl()} className="btn-secondary text-xs" download>↓ Export CSV</a>
      </div>

      <div className="flex gap-3 mb-5">
        <select className="input-field text-sm w-40" value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="">All languages</option>
          <option value="ENGLISH">English</option>
          <option value="TAMIL">Tamil</option>
          <option value="SINHALA">Sinhala</option>
        </select>
        <button onClick={fetchData} disabled={loading} className="btn-primary text-sm disabled:opacity-50">Apply</button>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>}

      {loading ? <div className="text-center py-16 text-gray-400">Loading…</div> : data && (
        <>
          {/* CER/WER notice */}
          <div className={`flex items-start gap-3 rounded-lg border p-4 mb-5 text-sm ${
            data.groundTruthSampleCount > 0
              ? "bg-green-50 border-green-200 text-green-800"
              : "bg-amber-50 border-amber-200 text-amber-800"
          }`}>
            <span className="text-lg flex-shrink-0">{data.groundTruthSampleCount > 0 ? "✓" : "⚠️"}</span>
            <p>{data.cerWerNote}</p>
          </div>

          {/* CER/WER Table */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden mb-6">
            <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-semibold text-gray-800 text-sm">
                CER / WER by Language and Engine
                <span className="ml-2 text-xs text-gray-400 font-normal">(requires verified ground truth)</span>
              </h3>
            </div>
            {data.cerWerMetrics.length === 0 ? (
              <p className="p-5 text-sm text-gray-400 italic">
                No CER/WER data available. Add verified ground-truth transcripts to enable these metrics.
              </p>
            ) : (
              <table className="min-w-full divide-y divide-gray-100 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">Language</th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">Engine</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Samples</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Avg CER</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Avg WER</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Min CER</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Max CER</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.cerWerMetrics.map((m, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="px-4 py-2 font-medium capitalize">{m.language.toLowerCase()}</td>
                      <td className="px-4 py-2 text-gray-600">{m.ocrEngine}</td>
                      <td className="px-4 py-2 text-right text-gray-700">{m.sampleCount}</td>
                      <td className={`px-4 py-2 text-right font-mono ${errorRateColor(m.avgCER)}`}>{fmt(m.avgCER)}</td>
                      <td className={`px-4 py-2 text-right font-mono ${errorRateColor(m.avgWER)}`}>{fmt(m.avgWER)}</td>
                      <td className="px-4 py-2 text-right font-mono text-gray-500">{fmt(m.minCER)}</td>
                      <td className="px-4 py-2 text-right font-mono text-gray-500">{fmt(m.maxCER)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Engine stats */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden mb-6">
            <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
              <h3 className="font-semibold text-gray-800 text-sm">Engine Usage & Confidence</h3>
            </div>
            {data.engineStats.length === 0 ? (
              <p className="p-5 text-sm text-gray-400 italic">No OCR results yet.</p>
            ) : (
              <table className="min-w-full divide-y divide-gray-100 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">Engine</th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">Language</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Pages</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Avg Confidence</th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">Avg Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.engineStats.map((s, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="px-4 py-2 font-medium">{s.ocrEngine}</td>
                      <td className="px-4 py-2 text-gray-600 capitalize">{(s.languageDetected ?? "unknown").toUpperCase()}</td>
                      <td className="px-4 py-2 text-right text-gray-700">{s.count}</td>
                      <td className="px-4 py-2 text-right">
                        {s.avgConfidence !== null
                          ? <span className={errorRateColor(1 - s.avgConfidence / 100)}>{s.avgConfidence?.toFixed(1)}%</span>
                          : <span className="text-gray-400">N/A</span>}
                      </td>
                      <td className="px-4 py-2 text-right text-gray-600">{fmtMs(s.avgProcessingMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Processing time summary */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="font-semibold text-gray-800 text-sm mb-3">OCR Processing Times</h3>
            {data.processingTimes.sampleCount === 0 ? (
              <p className="text-sm text-gray-400 italic">No OCR results yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                {[
                  { label: "Samples", value: String(data.processingTimes.sampleCount) },
                  { label: "Average", value: fmtMs(data.processingTimes.avgMs) },
                  { label: "Median",  value: fmtMs(data.processingTimes.medianMs) },
                  { label: "P95",     value: fmtMs(data.processingTimes.p95Ms) },
                  { label: "Max",     value: fmtMs(data.processingTimes.maxMs) },
                ].map((stat) => (
                  <div key={stat.label} className="bg-gray-50 rounded-lg p-3">
                    <p className="text-lg font-bold text-gray-900">{stat.value}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{stat.label}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
