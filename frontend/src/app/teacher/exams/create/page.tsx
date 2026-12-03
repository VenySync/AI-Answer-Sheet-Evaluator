"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import * as examApi from "@/lib/examApi";
import * as subjectApi from "@/lib/subjectApi";
import toast from "react-hot-toast";
import axios from "axios";

const LANGUAGE_OPTIONS = [
  { value: "ENGLISH", label: "English" },
  { value: "TAMIL", label: "தமிழ் (Tamil)" },
  { value: "SINHALA", label: "සිංහල (Sinhala)" },
];

export default function CreateExamPage() {
  const router = useRouter();
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const [subjects, setSubjects] = useState<subjectApi.Subject[]>([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    subjectId: "",
    academicYear: new Date().getFullYear().toString(),
    language: "ENGLISH",
    durationMinutes: "90",
    maxMarks: "100",
    passMarks: "40",
    startDate: "",
    endDate: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function fetchSubjects() {
      try {
        const res = await subjectApi.listSubjects();
        const subs = res.data?.subjects ?? [];
        setSubjects(subs);
        if (subs.length) {
          setForm((f) => ({ ...f, subjectId: subs[0].id }));
        }
      } catch {
        toast.error("Failed to load subjects.");
      }
    }
    if (!authLoading) fetchSubjects();
  }, [authLoading]);

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: "" }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.title) errs.title = "Title is required.";
    if (!form.subjectId) errs.subjectId = "Subject is required.";
    if (!form.academicYear) errs.academicYear = "Academic year is required.";
    if (!form.durationMinutes || isNaN(Number(form.durationMinutes)))
      errs.durationMinutes = "Valid duration required.";
    if (!form.maxMarks || isNaN(Number(form.maxMarks)))
      errs.maxMarks = "Valid max marks required.";
    if (!form.passMarks || isNaN(Number(form.passMarks)))
      errs.passMarks = "Valid pass marks required.";
    if (Number(form.passMarks) > Number(form.maxMarks))
      errs.passMarks = "Pass marks cannot exceed max marks.";

    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      const res = await examApi.createExam({
        title: form.title,
        description: form.description || undefined,
        subjectId: form.subjectId,
        academicYear: form.academicYear,
        language: form.language,
        durationMinutes: Number(form.durationMinutes),
        maxMarks: Number(form.maxMarks),
        passMarks: Number(form.passMarks),
        startDate: form.startDate || undefined,
        endDate: form.endDate || undefined,
      });
      toast.success("Exam created!");
      router.push(`/teacher/exams/${res.data?.exam.id}`);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        toast.error(err.response?.data?.message ?? "Failed to create exam.");
      } else {
        toast.error("Failed to create exam.");
      }
    } finally {
      setLoading(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout
      title="Create Exam"
      navItems={[
        { label: "Dashboard", href: "/teacher/dashboard" },
        { label: "Exams", href: "/teacher/exams" },
      ]}
    >
      <div className="max-w-2xl">
        <div className="dashboard-card">
          <form onSubmit={handleSubmit} className="space-y-5">
            <Input
              label="Exam Title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              error={errors.title}
              placeholder="e.g. Midterm Exam 2026"
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description (optional)
              </label>
              <textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                rows={3}
                className="block w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="Brief description of the exam..."
              />
            </div>

            <Select
              label="Subject"
              value={form.subjectId}
              onChange={(e) => set("subjectId", e.target.value)}
              error={errors.subjectId}
              options={subjects.map((s) => ({ value: s.id, label: s.name }))}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Academic Year"
                value={form.academicYear}
                onChange={(e) => set("academicYear", e.target.value)}
                error={errors.academicYear}
                placeholder="2026"
              />
              <Select
                label="Language"
                value={form.language}
                onChange={(e) => set("language", e.target.value)}
                options={LANGUAGE_OPTIONS}
              />
            </div>

            <Input
              label="Duration (minutes)"
              type="number"
              value={form.durationMinutes}
              onChange={(e) => set("durationMinutes", e.target.value)}
              error={errors.durationMinutes}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Max Marks"
                type="number"
                value={form.maxMarks}
                onChange={(e) => set("maxMarks", e.target.value)}
                error={errors.maxMarks}
              />
              <Input
                label="Pass Marks"
                type="number"
                value={form.passMarks}
                onChange={(e) => set("passMarks", e.target.value)}
                error={errors.passMarks}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Start Date (optional)"
                type="date"
                value={form.startDate}
                onChange={(e) => set("startDate", e.target.value)}
              />
              <Input
                label="End Date (optional)"
                type="date"
                value={form.endDate}
                onChange={(e) => set("endDate", e.target.value)}
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="submit" loading={loading}>
                Create Exam
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => router.push("/teacher/exams")}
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
