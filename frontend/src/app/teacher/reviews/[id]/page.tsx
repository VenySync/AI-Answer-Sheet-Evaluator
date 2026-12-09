"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import {
  getReview,
  approveReview,
  rejectReview,
  requestRevision,
  editCriterionMark,
  addComment,
  reopenReview,
  ReviewDetail,
  ReviewQuestion,
  ReviewCriterionMark,
  ReviewAction,
  ReviewStatus,
  REVIEW_STATUS_COLORS,
  REVIEW_STATUS_LABELS,
  ACTION_LABELS,
  marksColor,
} from "@/lib/reviewApi";
import { useRequireAuth as useAuth } from "@/hooks/useRequireAuth";

const POLL_INTERVAL_MS = 6000;

const navItems = [
  { label: "Dashboard",   href: "/teacher/dashboard" },
  { label: "Exams",       href: "/teacher/exams" },
  { label: "Submissions", href: "/teacher/answer-sheets" },
  { label: "Reviews",     href: "/teacher/reviews" },
  { label: "Profile",     href: "/teacher/profile" },
];

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ReviewDetailPage() {
  const { user, loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const params = useParams<{ id: string }>();
  const reviewId = params.id;

  const [review, setReview]           = useState<ReviewDetail | null>(null);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modal states
  const [showApprove, setShowApprove]   = useState(false);
  const [showReject, setShowReject]     = useState(false);
  const [showRevision, setShowRevision] = useState(false);
  const [showComment, setShowComment]   = useState(false);
  const [showReopen, setShowReopen]     = useState(false);

  const isAdmin = user?.role === "ADMIN";
  const isPending = review?.status === "PENDING_REVIEW" || review?.status === "NEEDS_REVISION";

  const fetchReview = useCallback(async () => {
    try {
      const res = await getReview(reviewId);
      if (res.success && res.data) {
        setReview(res.data);
        setError(null);
      } else {
        setError(res.message ?? "Failed to load review.");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load review.");
    } finally {
      setLoading(false);
    }
  }, [reviewId]);

  useEffect(() => {
    if (!authLoading) fetchReview();
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, [authLoading, fetchReview]);

  function refreshAfterAction(msg: string) {
    setActionSuccess(msg);
    setActionError(null);
    setShowApprove(false); setShowReject(false);
    setShowRevision(false); setShowComment(false); setShowReopen(false);
    fetchReview();
    setTimeout(() => setActionSuccess(null), 4000);
  }

  async function handleApprove(comment?: string, overrides?: Array<{ reviewedCriterionMarkId: string; approvedMarks: number; teacherNote?: string }>) {
    setActionLoading(true); setActionError(null);
    try {
      await approveReview(reviewId, comment, overrides);
      refreshAfterAction("Review approved successfully.");
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Approval failed.");
    } finally { setActionLoading(false); }
  }

  async function handleReject(reason: string, comment?: string) {
    setActionLoading(true); setActionError(null);
    try {
      await rejectReview(reviewId, reason, comment);
      refreshAfterAction("Review rejected.");
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Rejection failed.");
    } finally { setActionLoading(false); }
  }

  async function handleRevision(comment: string) {
    setActionLoading(true); setActionError(null);
    try {
      await requestRevision(reviewId, comment);
      refreshAfterAction("Revision requested.");
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Request failed.");
    } finally { setActionLoading(false); }
  }

  async function handleComment(comment: string) {
    setActionLoading(true); setActionError(null);
    try {
      await addComment(reviewId, comment);
      refreshAfterAction("Comment added.");
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Failed to add comment.");
    } finally { setActionLoading(false); }
  }

  async function handleReopen(note?: string) {
    setActionLoading(true); setActionError(null);
    try {
      await reopenReview(reviewId, note);
      refreshAfterAction("Review reopened.");
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Reopen failed.");
    } finally { setActionLoading(false); }
  }

  async function handleEditMark(markId: string, approvedMarks: number, teacherNote?: string) {
    setActionError(null);
    try {
      const res = await editCriterionMark(reviewId, markId, approvedMarks, teacherNote);
      if (res.success && res.data) setReview(res.data);
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Failed to update mark.");
    }
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  if (error || !review) {
    return (
      <DashboardLayout title="Review Detail" navItems={navItems}>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 text-sm">
          {error ?? "Review not found."}
        </div>
        <Link href="/teacher/reviews" className="mt-4 inline-block text-sm text-primary-600 hover:underline">
          ← Back to reviews
        </Link>
      </DashboardLayout>
    );
  }

  const statusColor = REVIEW_STATUS_COLORS[review.status];
  const statusLabel = REVIEW_STATUS_LABELS[review.status];
  const totalApproved = review.questions.reduce((s, q) => s + q.totalApprovedMarks, 0);
  const totalMax = review.questions.reduce((s, q) => s + q.totalMaxMarks, 0);

  return (
    <DashboardLayout title="Review Detail" navItems={navItems}>
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
        <Link href="/teacher/reviews" className="hover:text-primary-600">Reviews</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">
          {review.student.fullName} · {review.exam.title}
        </span>
      </div>

      {/* ── Mandatory disclaimer ─────────────────────────────────────────── */}
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-lg p-3 mb-5 text-sm text-amber-900">
        <span className="text-lg flex-shrink-0">⚠️</span>
        <p>
          <strong>AI-generated marks are provisional.</strong>{" "}
          Only teacher-approved marks can become official results.
        </p>
      </div>

      {/* ── Action feedback ──────────────────────────────────────────────── */}
      {actionSuccess && (
        <div className="bg-green-50 border border-green-200 text-green-700 rounded-lg p-3 mb-4 text-sm">
          ✓ {actionSuccess}
        </div>
      )}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">
          ✗ {actionError}
        </div>
      )}

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-lg border border-gray-200 p-5 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{review.student.fullName}</h2>
            <p className="text-sm text-gray-500">{review.student.email}</p>
            <p className="text-sm text-gray-500 mt-0.5">
              Exam:{" "}
              <Link href={`/teacher/exams/${review.exam.id}`} className="text-primary-600 hover:underline font-medium">
                {review.exam.title}
              </Link>
              {" "}· <span className="capitalize">{review.exam.language.toLowerCase()}</span>
              {" "}· {review.exam.academicYear}
            </p>
            <div className="flex gap-3 mt-1 text-xs text-gray-400">
              <Link href={`/teacher/answer-sheets/${review.answerSheetId}`} className="hover:text-primary-600 underline">
                View OCR →
              </Link>
              <Link href={`/teacher/answer-sheets/${review.answerSheetId}/evaluation`} className="hover:text-primary-600 underline">
                View AI Scores →
              </Link>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${statusColor}`}>
              {statusLabel}
            </span>
            {review.reviewedBy && (
              <p className="text-xs text-gray-400">Reviewed by {review.reviewedBy.fullName}</p>
            )}
          </div>
        </div>

        {/* Score summary */}
        <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xl font-bold text-gray-700">
              {review.totalAiMarks.toFixed(1)}
              <span className="text-sm font-normal text-gray-400">/{totalMax.toFixed(0)}</span>
            </p>
            <p className="text-xs text-gray-500 mt-0.5">AI suggested</p>
          </div>
          <div>
            <p className={`text-xl font-bold ${marksColor(totalApproved, totalMax)}`}>
              {totalApproved.toFixed(1)}
              <span className="text-sm font-normal text-gray-400">/{totalMax.toFixed(0)}</span>
            </p>
            <p className="text-xs text-gray-500 mt-0.5">Teacher marks</p>
          </div>
          <div>
            <p className="text-xl font-bold text-gray-700">{review.questions.length}</p>
            <p className="text-xs text-gray-500 mt-0.5">Question{review.questions.length !== 1 ? "s" : ""}</p>
          </div>
        </div>

        {/* Action buttons */}
        {isPending && (
          <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap gap-2">
            <button onClick={() => setShowApprove(true)} disabled={actionLoading}
              className="btn-primary text-sm disabled:opacity-50">
              ✓ Approve
            </button>
            <button onClick={() => setShowReject(true)} disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 text-sm disabled:opacity-50">
              ✗ Reject
            </button>
            <button onClick={() => setShowRevision(true)} disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg border border-orange-300 text-orange-600 hover:bg-orange-50 text-sm disabled:opacity-50">
              ↩ Request Revision
            </button>
            <button onClick={() => setShowComment(true)} disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 text-sm disabled:opacity-50">
              💬 Add Comment
            </button>
          </div>
        )}

        {review.status === "APPROVED" && isAdmin && (
          <div className="mt-4 pt-3 border-t border-gray-100">
            <button onClick={() => setShowReopen(true)} disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 text-sm">
              🔓 Reopen Review (Admin)
            </button>
          </div>
        )}

        {review.rejectionReason && (
          <div className="mt-3 bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700">
            <strong>Rejection reason:</strong> {review.rejectionReason}
          </div>
        )}
        {review.teacherComment && (
          <div className="mt-2 bg-blue-50 border border-blue-200 rounded p-3 text-sm text-blue-700">
            <strong>Teacher comment:</strong> {review.teacherComment}
          </div>
        )}
      </div>

      {/* ── OCR Pages preview ────────────────────────────────────────────── */}
      {review.pages.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4 mb-6">
          <h3 className="font-semibold text-gray-800 text-sm mb-3">OCR Text Preview</h3>
          <div className="space-y-2">
            {review.pages.map((p) => (
              <div key={p.id} className="text-sm">
                <p className="text-xs text-gray-400 font-medium mb-1 uppercase tracking-wide">
                  Page {p.pageNumber}
                  {p.ocrResult?.languageDetected && ` · ${p.ocrResult.languageDetected.toUpperCase()}`}
                  {p.ocrResult && ` · ${Math.round(p.ocrResult.confidence * 100)}% confidence`}
                </p>
                <pre className="whitespace-pre-wrap font-mono text-xs text-gray-700 bg-gray-50 border border-gray-100 rounded p-2 max-h-32 overflow-y-auto">
                  {p.ocrResult?.rawText || (
                    <span className="italic text-gray-400">(no OCR text)</span>
                  )}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Question / criteria marks ─────────────────────────────────────── */}
      <div className="space-y-5 mb-6">
        {review.questions.map((q) => (
          <QuestionReviewCard
            key={q.questionId}
            question={q}
            canEdit={isPending}
            onEditMark={handleEditMark}
          />
        ))}
      </div>

      {/* ── Audit history ────────────────────────────────────────────────── */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <h3 className="font-semibold text-gray-800 text-sm mb-3">Audit History</h3>
        {review.actions.length === 0 ? (
          <p className="text-sm text-gray-400 italic">No actions recorded.</p>
        ) : (
          <ol className="relative border-l border-gray-200 ml-3 space-y-4">
            {[...review.actions].reverse().map((a) => (
              <AuditEntry key={a.id} action={a} />
            ))}
          </ol>
        )}
      </div>

      {/* ── Modals ───────────────────────────────────────────────────────── */}
      {showApprove && (
        <ApproveModal
          review={review}
          loading={actionLoading}
          onConfirm={handleApprove}
          onCancel={() => setShowApprove(false)}
        />
      )}
      {showReject && (
        <RejectModal
          loading={actionLoading}
          onConfirm={handleReject}
          onCancel={() => setShowReject(false)}
        />
      )}
      {showRevision && (
        <SimpleTextModal
          title="Request Revision"
          label="Comment (required)"
          placeholder="Explain what needs to be corrected…"
          confirmLabel="Request Revision"
          loading={actionLoading}
          onConfirm={handleRevision}
          onCancel={() => setShowRevision(false)}
        />
      )}
      {showComment && (
        <SimpleTextModal
          title="Add Comment"
          label="Comment"
          placeholder="Add a note about this review…"
          confirmLabel="Add Comment"
          loading={actionLoading}
          onConfirm={handleComment}
          onCancel={() => setShowComment(false)}
        />
      )}
      {showReopen && (
        <SimpleTextModal
          title="Reopen Review"
          label="Reason (optional)"
          placeholder="Explain why this review is being reopened…"
          confirmLabel="Reopen"
          loading={actionLoading}
          required={false}
          onConfirm={handleReopen}
          onCancel={() => setShowReopen(false)}
        />
      )}
    </DashboardLayout>
  );
}

// ─── Question review card ─────────────────────────────────────────────────────

function QuestionReviewCard({
  question,
  canEdit,
  onEditMark,
}: {
  question: ReviewQuestion;
  canEdit: boolean;
  onEditMark: (markId: string, marks: number, note?: string) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full text-left px-5 py-4 bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold text-gray-900 text-sm">
              Q{question.questionNumber}.{" "}
              {question.questionText.length > 110
                ? question.questionText.slice(0, 110) + "…"
                : question.questionText}
            </p>
          </div>
          <div className="flex items-center gap-4 flex-shrink-0 text-sm">
            <span className="text-gray-400">AI: {question.totalAiMarks.toFixed(1)}</span>
            <span className={`font-semibold ${marksColor(question.totalApprovedMarks, question.totalMaxMarks)}`}>
              Teacher: {question.totalApprovedMarks.toFixed(1)}/{question.totalMaxMarks.toFixed(0)}
            </span>
            <span className="text-gray-400 text-xs">{expanded ? "▲" : "▼"}</span>
          </div>
        </div>
      </button>

      {expanded && (
        <div className="divide-y divide-gray-100">
          {question.criteria.map((c, i) => (
            <CriterionReviewRow
              key={c.id}
              criterion={c}
              canEdit={canEdit}
              onEdit={onEditMark}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Criterion review row ─────────────────────────────────────────────────────

function CriterionReviewRow({
  criterion,
  canEdit,
  onEdit,
}: {
  criterion: ReviewCriterionMark;
  canEdit: boolean;
  onEdit: (markId: string, marks: number, note?: string) => Promise<void>;
}) {
  const [editing, setEditing]       = useState(false);
  const [editValue, setEditValue]   = useState(criterion.approvedMarks.toString());
  const [editNote, setEditNote]     = useState(criterion.teacherNote ?? "");
  const [saving, setSaving]         = useState(false);
  const [editError, setEditError]   = useState("");
  const [showText, setShowText]     = useState(false);

  async function saveEdit() {
    const val = parseFloat(editValue);
    if (isNaN(val) || val < 0) { setEditError("Must be ≥ 0"); return; }
    if (val > criterion.maxMarks)  { setEditError(`Max is ${criterion.maxMarks}`); return; }
    setSaving(true); setEditError("");
    await onEdit(criterion.id, val, editNote || undefined);
    setSaving(false);
    setEditing(false);
  }

  return (
    <div className="px-5 py-3">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm text-gray-800 font-medium">{criterion.criterionText}</p>
          {criterion.aiScore?.rationale && (
            <p className="text-xs text-gray-400 italic mt-0.5">{criterion.aiScore.rationale}</p>
          )}
        </div>

        <div className="flex items-center gap-3 flex-shrink-0 text-sm">
          <span className="text-gray-400 text-xs">
            AI: {criterion.aiAwardedMarks.toFixed(1)}/{criterion.maxMarks}
          </span>

          {editing ? (
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={criterion.maxMarks}
                step={0.5}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="w-16 px-2 py-1 border rounded text-sm text-center"
                autoFocus
              />
              <button onClick={saveEdit} disabled={saving}
                className="text-xs text-green-600 hover:text-green-800 font-medium disabled:opacity-40">
                {saving ? "…" : "Save"}
              </button>
              <button onClick={() => { setEditing(false); setEditError(""); setEditValue(criterion.approvedMarks.toString()); }}
                className="text-xs text-gray-400 hover:text-gray-600">
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className={`font-semibold text-sm ${marksColor(criterion.approvedMarks, criterion.maxMarks)}`}>
                {criterion.approvedMarks.toFixed(1)}/{criterion.maxMarks}
              </span>
              {canEdit && (
                <button onClick={() => setEditing(true)}
                  className="text-xs text-primary-600 hover:underline">
                  Edit
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {editError && <p className="text-xs text-red-500 mt-1">{editError}</p>}

      {editing && (
        <div className="mt-2">
          <input
            type="text"
            placeholder="Optional note…"
            value={editNote}
            onChange={(e) => setEditNote(e.target.value)}
            className="input-field text-xs w-full"
          />
        </div>
      )}

      {criterion.teacherNote && !editing && (
        <p className="text-xs text-blue-600 mt-1 italic">📝 {criterion.teacherNote}</p>
      )}

      {criterion.aiScore && (
        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-xs text-gray-400">
            Similarity: {Math.round((criterion.aiScore.similarityScore ?? 0) * 100)}%
            {criterion.aiScore.modelUsed && ` · ${criterion.aiScore.modelUsed}`}
          </span>
          <button onClick={() => setShowText((v) => !v)}
            className="text-xs text-primary-600 hover:underline">
            {showText ? "Hide text ▲" : "Show text ▼"}
          </button>
        </div>
      )}

      {showText && criterion.aiScore && (
        <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-1">
              Student (OCR — unverified)
            </p>
            <pre className="whitespace-pre-wrap font-mono text-xs text-gray-700 bg-gray-50 border border-gray-100 rounded p-2 max-h-32 overflow-y-auto">
              {criterion.aiScore.studentText || <span className="italic text-gray-400">No text</span>}
            </pre>
          </div>
          <div>
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-1">
              Marking criterion
            </p>
            <pre className="whitespace-pre-wrap font-mono text-xs text-gray-700 bg-blue-50 border border-blue-100 rounded p-2 max-h-32 overflow-y-auto">
              {criterion.aiScore.referenceText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Audit entry ──────────────────────────────────────────────────────────────

function AuditEntry({ action }: { action: ReviewAction }) {
  const dotColor: Record<string, string> = {
    CREATED:        "bg-blue-400",
    APPROVED:       "bg-green-500",
    REJECTED:       "bg-red-500",
    NEEDS_REVISION: "bg-orange-400",
    MARK_EDITED:    "bg-yellow-400",
    COMMENT_ADDED:  "bg-gray-400",
    REOPENED:       "bg-purple-400",
  };

  return (
    <li className="ml-4 relative">
      <span className={`absolute -left-5 mt-1 w-2.5 h-2.5 rounded-full ${dotColor[action.actionType] ?? "bg-gray-400"}`} />
      <div>
        <p className="text-xs font-medium text-gray-700">
          {ACTION_LABELS[action.actionType]} · {action.actor.fullName}
          <span className="text-gray-400 font-normal ml-1">
            ({new Date(action.createdAt).toLocaleString()})
          </span>
        </p>
        {action.note && (
          <p className="text-xs text-gray-500 mt-0.5 italic">"{action.note}"</p>
        )}
      </div>
    </li>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function ModalWrapper({ title, children, onCancel }: { title: string; children: React.ReactNode; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <button onClick={onCancel} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ApproveModal({
  review,
  loading,
  onConfirm,
  onCancel,
}: {
  review: ReviewDetail;
  loading: boolean;
  onConfirm: (comment?: string, overrides?: Array<{ reviewedCriterionMarkId: string; approvedMarks: number; teacherNote?: string }>) => void;
  onCancel: () => void;
}) {
  const [comment, setComment] = useState("");
  const totalApproved = review.questions.reduce((s, q) => s + q.totalApprovedMarks, 0);
  const totalMax = review.questions.reduce((s, q) => s + q.totalMaxMarks, 0);

  return (
    <ModalWrapper title="Approve Review" onCancel={onCancel}>
      <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-4 text-sm text-green-800">
        You are approving <strong>{totalApproved.toFixed(1)}/{totalMax.toFixed(0)}</strong> marks.
        These will become the official teacher-approved marks for this student.
      </div>
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">Comment (optional)</label>
        <textarea
          className="input-field text-sm w-full"
          rows={3}
          placeholder="Any final notes…"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>
      <div className="flex gap-3 justify-end">
        <button onClick={onCancel} className="btn-secondary text-sm">Cancel</button>
        <button onClick={() => onConfirm(comment || undefined)} disabled={loading}
          className="btn-primary text-sm disabled:opacity-50">
          {loading ? "Approving…" : "Confirm Approval"}
        </button>
      </div>
    </ModalWrapper>
  );
}

function RejectModal({
  loading,
  onConfirm,
  onCancel,
}: {
  loading: boolean;
  onConfirm: (reason: string, comment?: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason]   = useState("");
  const [comment, setComment] = useState("");
  const [err, setErr]         = useState("");

  return (
    <ModalWrapper title="Reject Review" onCancel={onCancel}>
      <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-sm text-red-800">
        Rejected evaluations cannot be published as official results.
      </div>
      <div className="mb-3">
        <label className="block text-sm font-medium text-gray-700 mb-1">Rejection reason <span className="text-red-500">*</span></label>
        <textarea
          className="input-field text-sm w-full"
          rows={3}
          placeholder="Explain why this evaluation is being rejected…"
          value={reason}
          onChange={(e) => { setReason(e.target.value); setErr(""); }}
        />
        {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
      </div>
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">Additional comment (optional)</label>
        <textarea className="input-field text-sm w-full" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <div className="flex gap-3 justify-end">
        <button onClick={onCancel} className="btn-secondary text-sm">Cancel</button>
        <button
          onClick={() => {
            if (!reason.trim()) { setErr("Rejection reason is required."); return; }
            onConfirm(reason, comment || undefined);
          }}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium disabled:opacity-50"
        >
          {loading ? "Rejecting…" : "Confirm Rejection"}
        </button>
      </div>
    </ModalWrapper>
  );
}

function SimpleTextModal({
  title,
  label,
  placeholder,
  confirmLabel,
  loading,
  required = true,
  onConfirm,
  onCancel,
}: {
  title: string;
  label: string;
  placeholder: string;
  confirmLabel: string;
  loading: boolean;
  required?: boolean;
  onConfirm: (text: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [err, setErr]   = useState("");

  return (
    <ModalWrapper title={title} onCancel={onCancel}>
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        <textarea
          className="input-field text-sm w-full"
          rows={3}
          placeholder={placeholder}
          value={text}
          onChange={(e) => { setText(e.target.value); setErr(""); }}
        />
        {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
      </div>
      <div className="flex gap-3 justify-end">
        <button onClick={onCancel} className="btn-secondary text-sm">Cancel</button>
        <button
          onClick={() => {
            if (required && !text.trim()) { setErr("This field is required."); return; }
            onConfirm(text);
          }}
          disabled={loading}
          className="btn-primary text-sm disabled:opacity-50"
        >
          {loading ? "Saving…" : confirmLabel}
        </button>
      </div>
    </ModalWrapper>
  );
}
