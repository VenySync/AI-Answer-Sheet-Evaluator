"use client";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import * as questionApi from "@/lib/questionApi";
import * as examApi from "@/lib/examApi";
import toast from "react-hot-toast";
import axios from "axios";

const QUESTION_TYPES = [
  { value: "SHORT_ANSWER", label: "Short Answer" },
  { value: "LONG_ANSWER", label: "Long Answer" },
  { value: "ESSAY", label: "Essay" },
  { value: "STRUCTURED", label: "Structured" },
];

export default function CreateQuestionPage() {
  const params = useParams();
  const examId = params.id as string;
  const router = useRouter();
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const [exam, setExam] = useState<examApi.Exam | null>(null);
  const [form, setForm] = useState({
    questionNumber: "",
    questionText: "",
    questionType: "SHORT_ANSWER",
    marks: "",
    instructions: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    examApi
      .getExam(examId)
      .then((res) => {
        setExam(res.data?.exam ?? null);
        const nextNumber = ((res.data?.exam.questions ?? []) as unknown[]).length + 1;
        setForm((f) => ({ ...f, questionNumber: String(nextNumber) }));
      })
      .catch(() => toast.error("Exam not found."))
      .finally(() => setLoading(false));
  }, [examId, authLoading]);

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: "" }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.questionNumber || isNaN(Number(form.questionNumber)))
      errs.questionNumber = "Valid question number required.";
    if (!form.questionText) errs.questionText = "Question text is required.";
    if (!form.marks || isNaN(Number(form.marks)) || Number(form.marks) <= 0)
      errs.marks = "Valid marks required.";

    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      await questionApi.createQuestion(examId, {
        questionNumber: Number(form.questionNumber),
        questionText: form.questionText,
        questionType: form.questionType,
        marks: Number(form.marks),
        instructions: form.instructions || undefined,
      });
      toast.success("Question added.");
      router.push(`/teacher/exams/${examId}/questions`);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout
      title="Add Question"
      navItems={[
        { label: "Dashboard", href: "/teacher/dashboard" },
        { label: "Exams", href: "/teacher/exams" },
        { label: exam?.title ?? "Exam", href: `/teacher/exams/${examId}` },
      ]}
    >
      <div className="max-w-2xl">
        <div className="dashboard-card">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Question Number"
                type="number"
                value={form.questionNumber}
                onChange={(e) => set("questionNumber", e.target.value)}
                error={errors.questionNumber}
              />
              <Select
                label="Question Type"
                value={form.questionType}
                onChange={(e) => set("questionType", e.target.value)}
                options={QUESTION_TYPES}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Question Text
              </label>
              <textarea
                value={form.questionText}
                onChange={(e) => set("questionText", e.target.value)}
                rows={4}
                className={`block w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  errors.questionText ? "border-red-500" : "border-gray-300"
                }`}
                placeholder="Enter the full question text..."
              />
              {errors.questionText && (
                <p className="text-xs text-red-600 mt-1">{errors.questionText}</p>
              )}
            </div>

            <Input
              label="Marks"
              type="number"
              value={form.marks}
              onChange={(e) => set("marks", e.target.value)}
              error={errors.marks}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Instructions (optional)
              </label>
              <textarea
                value={form.instructions}
                onChange={(e) => set("instructions", e.target.value)}
                rows={2}
                className="block w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="Special instructions for this question..."
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="submit" loading={saving}>Add Question</Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => router.push(`/teacher/exams/${examId}/questions`)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
