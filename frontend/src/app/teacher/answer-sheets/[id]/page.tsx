"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  getOcrResults,
  OcrDetail,
  OcrPage,
  ENGINE_LABELS,
  confidenceColor,
  formatConfidence,
} from "@/lib/ocrApi";
import { getAnswerSheet } from "@/lib/answerSheetApi";

const POLL_INTERVAL_MS = 5000; // poll every 5 s while PROCESSING

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  PROCESSING: "bg-blue-100 text-blue-800",
  PROCESSED: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-800",
};

export default function TeacherAnswerSheetDetailPage() {
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sheetId = params.id;

  const [detail, setDetail] = useState<OcrDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchDetail = useCallback(async () => {
    try {
      const res = await getOcrResults(sheetId);
      if (res.success && res.data) {
        setDetail(res.data);
        setError(null);
        // Keep polling while PROCESSING
        if (res.data.uploadStatus === "PROCESSING") {
          pollRef.current = setTimeout(fetchDetail, POLL_INTERVAL_MS);
        }
      } else {
        setError(res.message ?? "Failed to load OCR results.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load OCR results.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [sheetId]);

  useEffect(() => {
    if (!authLoading) {
      fetchDetail();
    }
    return () => {
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [authLoading, fetchDetail]);

  const navItems = [
    { label: "Dashboard", href: "/teacher/dashboard" },
    { label: "Exams", href: "/teacher/exams" },
    { label: "Submissions", href: "/teacher/answer-sheets" },
    { label: "Profile", href: "/teacher/profile" },
  ];

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  if (error) {
    return (
      <DashboardLayout title="OCR Results" navItems={navItems}>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
        <Link
          href="/teacher/answer-sheets"
          className="mt-4 inline-block text-sm text-primary-600 hover:underline"
        >
          ← Back to submissions
        </Link>
      </DashboardLayout>
    );
  }

  if (!detail) return null;

  return (
    <DashboardLayout title="OCR Results" navItems={navItems}>
      {/* Back link */}
      <Link
        href="/teacher/answer-sheets"
        className="text-sm text-primary-600 hover:underline mb-4 inline-block"
      >
        ← Back to all submissions
      </Link>

      {/* Header card */}
      <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {detail.originalFilename}
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {detail.student.fullName} &bull;{" "}
              <span className="text-gray-400">{detail.student.email}</span>
            </p>
            <p className="text-sm text-gray-500 mt-0.5">
              Exam:{" "}
              <Link
                href={`/teacher/exams/${detail.exam.id}`}
                className="text-primary-600 hover:underline font-medium"
              >
                {detail.exam.title}
              </Link>{" "}
              &bull; {detail.exam.academicYear} &bull;{" "}
              <span className="capitalize">{detail.exam.language.toLowerCase()}</span>
            </p>
          </div>
          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
              STATUS_COLORS[detail.uploadStatus] ?? "bg-gray-100 text-gray-700"
            }`}
          >
            {detail.uploadStatus}
            {detail.uploadStatus === "PROCESSING" && (
              <span className="ml-2 animate-spin inline-block w-3 h-3 border border-current rounded-full border-t-transparent" />
            )}
          </span>
        </div>

        {/* Phase 6: link to AI evaluation */}
        {detail.uploadStatus === "PROCESSED" && (
          <div className="mt-3 pt-3 border-t border-gray-100">
            <Link
              href={`/teacher/answer-sheets/${sheetId}/evaluation`}
              className="inline-flex items-center gap-1.5 text-sm text-primary-600 hover:underline font-medium"
            >
              🤖 View AI Evaluation Results →
            </Link>
          </div>
        )}

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-sm">
          <div>
            <dt className="text-gray-500">Pages</dt>
            <dd className="font-medium text-gray-900">
              {detail.pageCount ?? detail.pages.length}
            </dd>
          </div>
          <div>
            <dt className="text-gray-500">File type</dt>
            <dd className="font-medium text-gray-900">{detail.mimeType}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Uploaded</dt>
            <dd className="font-medium text-gray-900">
              {new Date(detail.createdAt).toLocaleDateString()}
            </dd>
          </div>
          <div>
            <dt className="text-gray-500">OCR pages</dt>
            <dd className="font-medium text-gray-900">
              {detail.pages.filter((p) => p.ocrResult !== null).length} /{" "}
              {detail.pages.length}
            </dd>
          </div>
        </dl>
      </div>

      {/* AI disclaimer banner */}
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6 text-sm text-amber-800">
        <span className="text-lg flex-shrink-0">⚠️</span>
        <p>
          <strong>AI-generated text — requires teacher verification.</strong>{" "}
          {detail.ocrDisclaimer}
        </p>
      </div>

      {/* PROCESSING state */}
      {detail.uploadStatus === "PROCESSING" && (
        <div className="text-center py-12 text-gray-500">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-blue-500 mx-auto mb-3" />
          <p className="font-medium">OCR processing in progress…</p>
          <p className="text-sm mt-1">This page will update automatically.</p>
        </div>
      )}

      {/* PENDING state */}
      {detail.uploadStatus === "PENDING" && (
        <div className="text-center py-12 text-gray-400">
          <p className="text-4xl mb-3">⏳</p>
          <p className="font-medium">Waiting for OCR to start…</p>
        </div>
      )}

      {/* FAILED state */}
      {detail.uploadStatus === "FAILED" && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          OCR processing failed for this answer sheet. The original file is
          still available. Please contact a system administrator if this
          persists.
        </div>
      )}

      {/* OCR results per page */}
      {detail.uploadStatus === "PROCESSED" && (
        <div className="space-y-6">
          {detail.pages.map((page) => (
            <PageOcrCard key={page.id} page={page} />
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

// ─── Page OCR Card ────────────────────────────────────────────────────────────

function PageOcrCard({ page }: { page: OcrPage }) {
  const [expanded, setExpanded] = useState(true);
  const ocr = page.ocrResult;

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      {/* Page header */}
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center justify-between px-5 py-3 bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <span className="font-medium text-gray-900 text-sm">
          Page {page.pageNumber}
        </span>
        <div className="flex items-center gap-3">
          {ocr ? (
            <>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${confidenceColor(
                  ocr.confidence
                )}`}
              >
                {formatConfidence(ocr.confidence)} confidence
              </span>
              <span className="text-xs text-gray-400">
                {ENGINE_LABELS[ocr.ocrEngine] ?? ocr.ocrEngine}
              </span>
              {ocr.languageDetected && (
                <span className="text-xs text-gray-400 uppercase">
                  {ocr.languageDetected}
                </span>
              )}
              <span className="text-xs text-gray-300">
                {ocr.processingTimeMs}ms
              </span>
            </>
          ) : (
            <span className="text-xs text-gray-400">No OCR result</span>
          )}
          <span className="text-gray-400 text-xs">{expanded ? "▲" : "▼"}</span>
        </div>
      </button>

      {/* OCR text */}
      {expanded && (
        <div className="px-5 py-4">
          {ocr ? (
            <>
              <p className="text-xs text-gray-400 mb-2 italic">
                AI-extracted text — unverified. Teacher review required before
                use in evaluation.
              </p>
              <pre className="whitespace-pre-wrap font-mono text-sm text-gray-800 bg-gray-50 rounded p-3 border border-gray-100 max-h-96 overflow-y-auto">
                {ocr.rawText || (
                  <span className="text-gray-400 italic">
                    (no text extracted — blank page or unrecognised handwriting)
                  </span>
                )}
              </pre>
            </>
          ) : (
            <p className="text-sm text-gray-400 italic">
              OCR has not been run on this page yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
