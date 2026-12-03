"use client";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import * as examApi from "@/lib/examApi";
import toast from "react-hot-toast";
import axios from "axios";

const STATUS_COLORS: Record<string, "blue" | "green" | "yellow" | "red"> = {
  DRAFT: "yellow",
  PUBLISHED: "green",
  COMPLETED: "blue",
  ARCHIVED: "red",
};

export default function ExamDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { user, loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const [exam, setExam] = useState<examApi.Exam | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    examApi
      .getExam(id)
      .then((res) => setExam(res.data?.exam ?? null))
      .catch(() => toast.error("Exam not found."))
      .finally(() => setLoading(false));
  }, [id, authLoading]);

  async function handlePublish() {
    if (!exam) return;
    setActionLoading(true);
    try {
      const res = await examApi.publishExam(id);
      setExam(res.data?.exam ?? exam);
      toast.success("Exam published.");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleUnpublish() {
    if (!exam) return;
    setActionLoading(true);
    try {
      const res = await examApi.unpublishExam(id);
      setExam(res.data?.exam ?? exam);
      toast.success("Exam set to draft.");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDelete() {
    if (!exam) return;
    if (!confirm(`Delete "${exam.title}"? This cannot be undone.`)) return;
    setActionLoading(true);
    try {
      await examApi.deleteExam(id);
      toast.success("Exam deleted.");
      router.push("/teacher/exams");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
      setActionLoading(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  if (!exam) {
    return (
      <DashboardLayout title="Exam Not Found" navItems={[{ label: "Exams", href: "/teacher/exams" }]}>
        <p className="text-gray-500">Exam not found.</p>
      </DashboardLayout>
    );
  }

  const isOwner = exam.createdByUserId === user?.id;
  const isAdmin = user?.role === "ADMIN";
  const canEdit = (isOwner || isAdmin) && exam.status === "DRAFT";
  const canPublish = (isOwner || isAdmin) && exam.status === "DRAFT";
  const canUnpublish = (isOwner || isAdmin) && exam.status === "PUBLISHED";
  const canDelete = isAdmin && exam.status === "DRAFT";

  const questions = (exam.questions as { id: string; questionNumber: number; questionText: string; marks: number; questionType: string }[]) ?? [];

  return (
    <DashboardLayout
      title="Exam Details"
      navItems={[
        { label: "Dashboard", href: "/teacher/dashboard" },
        { label: "Exams", href: "/teacher/exams" },
      ]}
    >
      <div className="max-w-4xl space-y-6">
        {/* Header card */}
        <div className="dashboard-card">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">{exam.title}</h2>
              {exam.description && (
                <p className="text-gray-600 mt-1 text-sm">{exam.description}</p>
              )}
            </div>
            <Badge color={STATUS_COLORS[exam.status]}>{exam.status}</Badge>
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3 text-sm">
            <div>
              <dt className="text-gray-500">Subject</dt>
              <dd className="font-medium">{exam.subject?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Academic Year</dt>
              <dd className="font-medium">{exam.academicYear}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Language</dt>
              <dd className="font-medium">{exam.language}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Duration</dt>
              <dd className="font-medium">{exam.durationMinutes} min</dd>
            </div>
            <div>
              <dt className="text-gray-500">Max Marks</dt>
              <dd className="font-medium">{exam.maxMarks}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Pass Marks</dt>
              <dd className="font-medium">{exam.passMarks}</dd>
            </div>
            {exam.startDate && (
              <div>
                <dt className="text-gray-500">Start Date</dt>
                <dd className="font-medium">{new Date(exam.startDate).toLocaleDateString()}</dd>
              </div>
            )}
            {exam.endDate && (
              <div>
                <dt className="text-gray-500">End Date</dt>
                <dd className="font-medium">{new Date(exam.endDate).toLocaleDateString()}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Actions */}
        <div className="dashboard-card flex flex-wrap gap-3">
          <Link href={`/teacher/exams/${id}/questions`}>
            <Button>Manage Questions ({questions.length})</Button>
          </Link>
          {canEdit && (
            <Link href={`/teacher/exams/${id}/edit`}>
              <Button variant="secondary">Edit Exam</Button>
            </Link>
          )}
          {canPublish && (
            <Button onClick={handlePublish} loading={actionLoading} variant="primary">
              Publish Exam
            </Button>
          )}
          {canUnpublish && (
            <Button onClick={handleUnpublish} loading={actionLoading} variant="secondary">
              Unpublish
            </Button>
          )}
          {canDelete && (
            <Button onClick={handleDelete} loading={actionLoading} variant="danger">
              Delete Exam
            </Button>
          )}
          <Button variant="secondary" onClick={() => router.push("/teacher/exams")}>
            ← Back
          </Button>
        </div>

        {/* Questions list */}
        <div className="dashboard-card">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              Questions ({questions.length})
            </h3>
            {exam.status === "DRAFT" && (
              <Link href={`/teacher/exams/${id}/questions/create`}>
                <Button size="sm">+ Add Question</Button>
              </Link>
            )}
          </div>

          {questions.length === 0 ? (
            <p className="text-gray-500 text-sm text-center py-6">
              No questions yet.{" "}
              {exam.status === "DRAFT" && (
                <Link href={`/teacher/exams/${id}/questions/create`} className="text-primary-600 hover:underline">
                  Add the first question
                </Link>
              )}
            </p>
          ) : (
            <div className="space-y-3">
              {questions.map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:bg-gray-50"
                >
                  <div>
                    <span className="font-medium text-sm text-gray-700">
                      Q{q.questionNumber}.{" "}
                    </span>
                    <span className="text-sm text-gray-900">{q.questionText}</span>
                    <span className="ml-2 text-xs text-gray-500">({q.questionType})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-gray-700">{q.marks} marks</span>
                    <Link href={`/teacher/exams/${id}/questions/${q.id}/marking-scheme`}>
                      <Button size="sm" variant="secondary">Scheme</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
