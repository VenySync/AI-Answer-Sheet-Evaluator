"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  getEvaluation,
  triggerEvaluation,
  EvaluationDetail,
  QuestionEvaluation,
  CriterionScore,
  EvaluationStatus,
  EVAL_STATUS_COLORS,
  EVAL_STATUS_LABELS,
  similarityColor,
  marksColor,
  formatSimilarity,
} from "@/lib/evaluationApi";

const POLL_INTERVAL_MS = 6000; // poll while QUEUED or PROCESSING

const navItems = [
  { label: "Dashboard",   href: "/teacher/dashboard" },
  { label: "Exams",       href: "/teacher/exams" },
  { label: "Submissions", href: "/teacher/answer-sheets" },
  { label: "Reviews",     href: "/teacher/reviews" },
  { label: "Profile",     href: "/teacher/profile" },
];

// ─── Main page ────────────────────────────────────────────────────────────────

export default function TeacherEvaluationPage() {
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const params = useParams<{ id: string }>();
  const sheetId = params.id;

  const [detail, setDetail]       = useState<EvaluationDetail | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [triggering, setTriggering] = useState(false);
  const [triggerMsg, setTriggerMsg] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isActive = (s: EvaluationStatus) =>
    s === "QUEUED" || s === "PROCESSING";

  const fetchDetail = useCallback(async () => {
    try {
      const res = await getEvaluation(sheetId);
      if (res.success && res.data) {
        setDetail(res.data);
        setError(null);
        if (isActive(res.data.evaluationStatus)) {
          pollRef.current = setTimeout(fetchDetail, POLL_INTERVAL_MS);
        }
      } else {
        setError(res.message ?? "Failed to load evaluation.");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load evaluation.");
    } finally {
      setLoading(false);
    }
  }, [sheetId]);

  useEffect(() => {
    if (!authLoading) fetchDetail();
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, [authLoading, fetchDetail]);

  async function handleTrigger() {
    setTriggering(true);
    setTriggerMsg(null);
    try {
      const res = await triggerEvaluation(sheetId);
      setTriggerMsg(res.message ?? "Evaluation queued.");
      // start polling
      setTimeout(fetchDetail, 2000);
    } catch {
      setTriggerMsg("Failed to trigger evaluation. Try again.");
    } finally {
      setTriggering(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  if (error) {
    return (
      <DashboardLayout title="Evaluation Results" navItems={navItems}>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error}
        </div>
        <Link href={`/teacher/answer-sheets/${sheetId}`}
          className="mt-4 inline-block text-sm text-primary-600 hover:underline">
          ← Back to sheet detail
        </Link>
      </DashboardLayout>
    );
  }

  if (!detail) return null;

  const statusColor = EVAL_STATUS_COLORS[detail.evaluationStatus];
  const statusLabel = EVAL_STATUS_LABELS[detail.evaluationStatus];
  const pct = detail.overallMaxMarks > 0
    ? Math.round((detail.overallAwardedMarks / Number(detail.overallMaxMarks)) * 100)
    : 0;

  return (
    <DashboardLayout title="AI Evaluation Results" navItems={navItems}>
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
        <Link href="/teacher/answer-sheets" className="hover:text-primary-600">Submissions</Link>
        <span>/</span>
        <Link href={`/teacher/answer-sheets/${sheetId}`} className="hover:text-primary-600">
          Sheet Detail
        </Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">Evaluation</span>
      </div>

      {/* ── Mandatory AI disclaimer ───────────────────────────────────────── */}
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg p-4 mb-6 text-sm text-amber-900">
        <span className="text-xl flex-shrink-0">⚠️</span>
        <div>
          <p className="font-semibold">
            AI-generated marks are suggestions only.
          </p>
          <p className="mt-0.5">
            A teacher must review and approve all marks before they become
            official.&nbsp;
            <span className="italic">{detail.evaluationDisclaimer}</span>
          </p>
        </div>
      </div>

      {/* ── Header card ───────────────────────────────────────────────────── */}
      <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {detail.student.fullName}
            </h2>
            <p className="text-sm text-gray-500">{detail.student.email}</p>
            <p className="text-sm text-gray-500 mt-0.5">
              Exam:{" "}
              <Link href={`/teacher/exams/${detail.exam.id}`}
                className="text-primary-600 hover:underline font-medium">
                {detail.exam.title}
              </Link>
              {" "}·{" "}
              <span className="capitalize">
                {detail.exam.language.toLowerCase()}
              </span>
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium border ${statusColor}`}>
              {isActive(detail.evaluationStatus) && (
                <span className="animate-spin inline-block w-3 h-3 border border-current rounded-full border-t-transparent" />
              )}
              {statusLabel}
            </span>

            {/* Re-trigger button */}
            {(detail.evaluationStatus === "COMPLETED" ||
              detail.evaluationStatus === "FAILED" ||
              detail.evaluationStatus === "NOT_STARTED") && (
              <button
                onClick={handleTrigger}
                disabled={triggering}
                className="text-xs text-primary-600 hover:underline disabled:opacity-50"
              >
                {triggering ? "Queuing…" : "Re-evaluate"}
              </button>
            )}
            {triggerMsg && (
              <p className="text-xs text-gray-500">{triggerMsg}</p>
            )}
          </div>
        </div>

        {/* Overall score summary + Phase 7 Review link */}
        {detail.evaluationStatus === "COMPLETED" && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <div className="grid grid-cols-3 gap-4 text-center mb-3">
              <div>
                <p className="text-2xl font-bold text-gray-900">
                  {detail.overallAwardedMarks.toFixed(1)}
                  <span className="text-sm font-normal text-gray-400">
                    /{Number(detail.overallMaxMarks).toFixed(0)}
                </span>
              </p>
              <p className="text-xs text-gray-500 mt-0.5">Suggested marks</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{pct}%</p>
              <p className="text-xs text-gray-500 mt-0.5">Score percentage</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">
                {detail.questions.length}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                Question{detail.questions.length !== 1 ? "s" : ""} scored
              </p>
            </div>
          </div>
            {/* Phase 7: Start Teacher Review */}
            <div className="text-center pt-1">
              <Link
                href={`/teacher/answer-sheets/${sheetId}/review`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:underline"
              >
                ✅ Start Teacher Review →
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* ── Status-specific bodies ────────────────────────────────────────── */}
      {detail.evaluationStatus === "NOT_STARTED" && (
        <NotStartedState onTrigger={handleTrigger} triggering={triggering} />
      )}

      {isActive(detail.evaluationStatus) && <ProcessingState />}

      {detail.evaluationStatus === "FAILED" && (
        <FailedState onRetry={handleTrigger} triggering={triggering} />
      )}

      {detail.evaluationStatus === "COMPLETED" && detail.questions.length === 0 && (
        <div className="text-center py-12 text-gray-400">
          <p className="text-4xl mb-3">📭</p>
          <p className="font-medium">No marking criteria found for this exam.</p>
          <p className="text-sm mt-1">
            Add marking schemes in the exam editor, then re-evaluate.
          </p>
        </div>
      )}

      {detail.evaluationStatus === "COMPLETED" && detail.questions.length > 0 && (
        <div className="space-y-6">
          {detail.questions.map((q) => (
            <QuestionCard key={q.questionId} question={q} />
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function NotStartedState({
  onTrigger,
  triggering,
}: {
  onTrigger: () => void;
  triggering: boolean;
}) {
  return (
    <div className="text-center py-16">
      <p className="text-5xl mb-4">🤖</p>
      <h3 className="text-lg font-semibold text-gray-800 mb-2">
        Evaluation not started
      </h3>
      <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">
        OCR text has been extracted. Click the button below to start the
        AI evaluation against the marking scheme.
      </p>
      <button
        onClick={onTrigger}
        disabled={triggering}
        className="btn-primary disabled:opacity-50"
      >
        {triggering ? "Starting…" : "Start Evaluation"}
      </button>
    </div>
  );
}

function ProcessingState() {
  return (
    <div className="text-center py-16 text-gray-500">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-indigo-500 mx-auto mb-4" />
      <p className="font-semibold text-gray-700">Evaluation in progress…</p>
      <p className="text-sm mt-1">
        LaBSE is scoring answers against marking criteria.
        This page updates automatically.
      </p>
    </div>
  );
}

function FailedState({
  onRetry,
  triggering,
}: {
  onRetry: () => void;
  triggering: boolean;
}) {
  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
      <p className="text-3xl mb-3">❌</p>
      <p className="font-semibold text-red-800 mb-1">Evaluation failed</p>
      <p className="text-sm text-red-600 mb-4">
        The NLP evaluation pipeline encountered an error. The original OCR
        text is still available on the Sheet Detail page.
      </p>
      <button
        onClick={onRetry}
        disabled={triggering}
        className="btn-primary bg-red-600 hover:bg-red-700 disabled:opacity-50"
      >
        {triggering ? "Retrying…" : "Retry Evaluation"}
      </button>
    </div>
  );
}

function QuestionCard({ question }: { question: QuestionEvaluation }) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      {/* Question header */}
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full text-left px-5 py-4 bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <p className="font-semibold text-gray-900 text-sm">
              Q{question.questionNumber}.&nbsp;
              {question.questionText.length > 120
                ? question.questionText.slice(0, 120) + "…"
                : question.questionText}
            </p>
            <p className="text-xs text-gray-400 mt-0.5 capitalize">
              {question.questionType.replace(/_/g, " ").toLowerCase()}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <span className={`text-sm font-semibold ${marksColor(question.totalAwardedMarks, question.totalMaxMarks)}`}>
              {question.totalAwardedMarks.toFixed(1)} / {question.totalMaxMarks.toFixed(0)} marks
            </span>
            <span className="text-gray-400 text-xs">{expanded ? "▲" : "▼"}</span>
          </div>
        </div>
      </button>

      {/* Criteria list */}
      {expanded && (
        <div className="divide-y divide-gray-100">
          {question.criteria.map((c, i) => (
            <CriterionRow key={c.id ?? i} criterion={c} />
          ))}
        </div>
      )}
    </div>
  );
}

function CriterionRow({ criterion }: { criterion: CriterionScore }) {
  const [showText, setShowText] = useState(false);

  return (
    <div className="px-5 py-4">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div className="flex-1">
          <p className="text-sm font-medium text-gray-800">
            {criterion.criterionText}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0 text-sm">
          {/* Similarity badge */}
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${similarityColor(criterion.similarityScore)}`}
          >
            {formatSimilarity(criterion.similarityScore)} match
          </span>
          {/* Marks */}
          <span className={marksColor(criterion.awardedMarks, criterion.maxMarks)}>
            {criterion.awardedMarks.toFixed(1)}&thinsp;/&thinsp;{criterion.maxMarks.toFixed(0)}
          </span>
        </div>
      </div>

      {/* Rationale */}
      {criterion.rationale && (
        <p className="text-xs text-gray-500 italic mb-2">{criterion.rationale}</p>
      )}

      {/* Model + processing time */}
      <div className="flex items-center gap-3 text-xs text-gray-400 mb-2">
        <span>Model: {criterion.modelUsed}</span>
        <span>·</span>
        <span>{criterion.processingTimeMs}ms</span>
      </div>

      {/* Toggle student text */}
      <button
        onClick={() => setShowText((v) => !v)}
        className="text-xs text-primary-600 hover:underline"
      >
        {showText ? "Hide OCR text ▲" : "Show OCR text ▼"}
      </button>

      {showText && (
        <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-gray-400 font-medium mb-1 uppercase tracking-wide">
              Student (OCR — unverified)
            </p>
            <pre className="whitespace-pre-wrap text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded p-2 max-h-40 overflow-y-auto font-mono">
              {criterion.studentText || (
                <span className="italic text-gray-400">No text</span>
              )}
            </pre>
          </div>
          <div>
            <p className="text-xs text-gray-400 font-medium mb-1 uppercase tracking-wide">
              Marking criterion
            </p>
            <pre className="whitespace-pre-wrap text-xs text-gray-700 bg-blue-50 border border-blue-100 rounded p-2 max-h-40 overflow-y-auto font-mono">
              {criterion.referenceText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
