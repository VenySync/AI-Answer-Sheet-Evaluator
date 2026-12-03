"use client";
import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Button } from "@/components/ui/Button";
import * as questionApi from "@/lib/questionApi";
import * as examApi from "@/lib/examApi";
import toast from "react-hot-toast";
import axios from "axios";

export default function QuestionsPage() {
  const params = useParams();
  const examId = params.id as string;
  const router = useRouter();
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const [questions, setQuestions] = useState<questionApi.Question[]>([]);
  const [exam, setExam] = useState<examApi.Exam | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [examRes, qRes] = await Promise.all([
        examApi.getExam(examId),
        questionApi.listQuestions(examId),
      ]);
      setExam(examRes.data?.exam ?? null);
      setQuestions(qRes.data?.questions ?? []);
    } catch {
      toast.error("Failed to load questions.");
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    if (!authLoading) fetchData();
  }, [authLoading, fetchData]);

  async function handleDelete(questionId: string) {
    if (!confirm("Delete this question?")) return;
    try {
      await questionApi.deleteQuestion(examId, questionId);
      toast.success("Question deleted.");
      fetchData();
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
    }
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  const isDraft = exam?.status === "DRAFT";
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks), 0);

  return (
    <DashboardLayout
      title="Manage Questions"
      navItems={[
        { label: "Dashboard", href: "/teacher/dashboard" },
        { label: "Exams", href: "/teacher/exams" },
        { label: exam?.title ?? "Exam", href: `/teacher/exams/${examId}` },
      ]}
    >
      <div className="max-w-4xl">
        <div className="flex justify-between items-center mb-6">
          <div>
            <p className="text-sm text-gray-500">
              {questions.length} question(s) · Total {totalMarks} / {exam?.maxMarks} marks
            </p>
          </div>
          {isDraft && (
            <Link href={`/teacher/exams/${examId}/questions/create`}>
              <Button>+ Add Question</Button>
            </Link>
          )}
        </div>

        {questions.length === 0 ? (
          <div className="text-center py-12 text-gray-500 dashboard-card">
            <p className="mb-4">No questions yet.</p>
            {isDraft && (
              <Link href={`/teacher/exams/${examId}/questions/create`}>
                <Button>Add First Question</Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {questions.map((q) => (
              <div key={q.id} className="dashboard-card">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-semibold text-gray-800">Q{q.questionNumber}.</span>
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {q.questionType.replace("_", " ")}
                      </span>
                      <span className="text-xs font-medium text-primary-700">
                        {q.marks} marks
                      </span>
                    </div>
                    <p className="text-gray-900 text-sm">{q.questionText}</p>
                    {q.instructions && (
                      <p className="text-xs text-gray-500 mt-1 italic">{q.instructions}</p>
                    )}
                    {q.subQuestions && q.subQuestions.length > 0 && (
                      <div className="mt-2 ml-4 space-y-1">
                        {q.subQuestions.map((sq) => (
                          <p key={sq.id} className="text-xs text-gray-600">
                            ({sq.subNumber}) {sq.text} — {sq.marks} marks
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Link href={`/teacher/exams/${examId}/questions/${q.id}/marking-scheme`}>
                      <Button size="sm" variant="secondary">Marking Scheme</Button>
                    </Link>
                    {isDraft && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleDelete(q.id)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6">
          <Button variant="secondary" onClick={() => router.push(`/teacher/exams/${examId}`)}>
            ← Back to Exam
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
