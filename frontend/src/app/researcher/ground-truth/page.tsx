"use client";

import { useEffect, useState, useCallback } from "react";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { addGroundTruth, listGroundTruth } from "@/lib/researchApi";

const navItems = [
  { label: "Dashboard",    href: "/researcher/dashboard" },
  { label: "OCR Metrics",  href: "/researcher/ocr-metrics" },
  { label: "AI Metrics",   href: "/researcher/metrics" },
  { label: "Ground Truth", href: "/researcher/ground-truth" },
  { label: "Profile",      href: "/researcher/profile" },
];

interface GtEntry {
  id: string;
  language: string;
  transcribedText: string;
  notes: string | null;
  createdAt: string;
  page: { id: string; pageNumber: number; answerSheetId: string };
  transcribedBy: { fullName: string };
}

export default function GroundTruthPage() {
  const { loading: authLoading } = useRequireAuth(["RESEARCHER", "ADMIN"]);

  const [entries, setEntries]   = useState<GtEntry[]>([]);
  const [total, setTotal]       = useState(0);
  const [page, setPage]         = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);

  // Add form
  const [pageId, setPageId]         = useState("");
  const [text, setText]             = useState("");
  const [lang, setLang]             = useState<"ENGLISH"|"TAMIL"|"SINHALA">("ENGLISH");
  const [notes, setNotes]           = useState("");
  const [adding, setAdding]         = useState(false);
  const [addError, setAddError]     = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  const fetchEntries = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await listGroundTruth({ page, limit: 20 });
      if (res.success && (res.data as { items: GtEntry[]; total: number; totalPages: number })) {
        const d = res.data as { items: GtEntry[]; total: number; totalPages: number };
        setEntries(d.items);
        setTotal(d.total);
        setTotalPages(d.totalPages);
      } else { setError(res.message ?? "Failed to load."); }
    } catch { setError("Failed to load."); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { if (!authLoading) fetchEntries(); }, [authLoading, fetchEntries]);

  async function handleAdd() {
    if (!pageId.trim() || !text.trim()) { setAddError("Page ID and transcription are required."); return; }
    setAdding(true); setAddError(null);
    try {
      const res = await addGroundTruth(pageId.trim(), text, lang, notes || undefined);
      if (res.success) {
        setAddSuccess("Ground truth saved.");
        setPageId(""); setText(""); setNotes("");
        fetchEntries();
        setTimeout(() => setAddSuccess(null), 3000);
      } else { setAddError(res.message ?? "Failed."); }
    } catch (e: unknown) { setAddError(e instanceof Error ? e.message : "Failed."); }
    finally { setAdding(false); }
  }

  if (authLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
    </div>
  );

  return (
    <DashboardLayout title="Ground Truth Management" navItems={navItems}>
      <h2 className="text-lg font-semibold text-gray-900 mb-2">Ground Truth Transcripts</h2>
      <p className="text-sm text-gray-500 mb-5">
        Verified human transcriptions are required to calculate CER and WER.
        Enter the correct text for a given answer sheet page. This data is used only for research metrics.
      </p>

      {/* Add form */}
      <div className="bg-white border border-gray-200 rounded-lg p-5 mb-6">
        <h3 className="font-semibold text-gray-800 text-sm mb-3">Add / Update Ground Truth</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Answer Sheet Page ID <span className="text-red-500">*</span>
            </label>
            <input type="text" className="input-field text-sm w-full" placeholder="UUID of the page"
              value={pageId} onChange={(e) => setPageId(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Language</label>
            <select className="input-field text-sm w-full" value={lang}
              onChange={(e) => setLang(e.target.value as "ENGLISH"|"TAMIL"|"SINHALA")}>
              <option value="ENGLISH">English</option>
              <option value="TAMIL">Tamil (தமிழ்)</option>
              <option value="SINHALA">Sinhala (සිංහල)</option>
            </select>
          </div>
        </div>
        <div className="mb-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">
            Verified Transcription <span className="text-red-500">*</span>
          </label>
          <textarea className="input-field text-sm w-full" rows={4}
            placeholder="Enter the exact verified text as written by the student on this page…"
            value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="mb-4">
          <label className="block text-xs font-medium text-gray-600 mb-1">Notes (optional)</label>
          <input type="text" className="input-field text-sm w-full" placeholder="e.g. 'Partial page, bottom line unclear'"
            value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {addError && <p className="text-xs text-red-500 mb-2">{addError}</p>}
        {addSuccess && <p className="text-xs text-green-600 mb-2">✓ {addSuccess}</p>}
        <button onClick={handleAdd} disabled={adding} className="btn-primary text-sm disabled:opacity-50">
          {adding ? "Saving…" : "Save Ground Truth"}
        </button>
      </div>

      {/* List */}
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-gray-500">{total} entr{total !== 1 ? "ies" : "y"}</p>
        <button onClick={fetchEntries} disabled={loading} className="text-sm text-primary-600 hover:underline disabled:opacity-50">Refresh</button>
      </div>
      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>}

      {loading ? <div className="text-center py-10 text-gray-400">Loading…</div> :
      entries.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-3">📝</p>
          <p className="font-medium">No ground truth entries yet.</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {entries.map((e) => (
              <div key={e.id} className="bg-white border border-gray-200 rounded-lg p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="text-xs text-gray-400 font-mono">{e.page.answerSheetId} · Page {e.page.pageNumber}</p>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700 mt-1">
                      {e.language}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400">{new Date(e.createdAt).toLocaleDateString()} · {e.transcribedBy.fullName}</p>
                </div>
                <p className="text-sm text-gray-800 font-mono bg-gray-50 rounded p-2 max-h-28 overflow-y-auto">
                  {e.transcribedText}
                </p>
                {e.notes && <p className="text-xs text-gray-400 mt-1 italic">{e.notes}</p>}
              </div>
            ))}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                className="btn-secondary text-sm disabled:opacity-40">← Previous</button>
              <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="btn-secondary text-sm disabled:opacity-40">Next →</button>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}
