"use client";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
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

export default function EditExamPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const [subjects, setSubjects] = useState<subjectApi.Subject[]>([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    subjectId: "",
    academicYear: "",
    language: "ENGLISH",
    durationMinutes: "",
    maxMarks: "",
    passMarks: "",
    startDate: "",
    endDate: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    Promise.all([examApi.getExam(id), subjectApi.listSubjects()])
      .then(([examRes, subjectRes]) => {
        const exam = examRes.data?.exam;
        setSubjects(subjectRes.data?.subjects ?? []);
        if (exam) {
          setForm({
            title: exam.title,
            description: exam.description ?? "",
            subjectId: exam.subjectId,
            academicYear: exam.academicYear,
            language: exam.language,
            durationMinutes: String(exam.durationMinutes),
            maxMarks: String(exam.maxMarks),
            passMarks: String(exam.passMarks),
            startDate: exam.startDate ? exam.startDate.slice(0, 10) : "",
            endDate: exam.endDate ? exam.endDate.slice(0, 10) : "",
          });
        }
      })
      .catch(() => toast.error("Failed to load exam."))
      .finally(() => setLoading(false));
  }, [id, authLoading]);

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await examApi.updateExam(id, {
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
      toast.success("Exam updated.");
      router.push(`/teacher/exams/${id}`);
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
      title="Edit Exam"
      navItems={[
        { label: "Dashboard", href: "/teacher/dashboard" },
        { label: "Exams", href: "/teacher/exams" },
      ]}
    >
      <div className="max-w-2xl">
        <div className="dashboard-card">
          <form onSubmit={handleSubmit} className="space-y-5">
            <Input label="Exam Title" value={form.title} onChange={(e) => set("title", e.target.value)} />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                rows={3}
                className="block w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <Select
              label="Subject"
              value={form.subjectId}
              onChange={(e) => set("subjectId", e.target.value)}
              options={subjects.map((s) => ({ value: s.id, label: s.name }))}
            />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Academic Year" value={form.academicYear} onChange={(e) => set("academicYear", e.target.value)} />
              <Select label="Language" value={form.language} onChange={(e) => set("language", e.target.value)} options={LANGUAGE_OPTIONS} />
            </div>
            <Input label="Duration (minutes)" type="number" value={form.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Max Marks" type="number" value={form.maxMarks} onChange={(e) => set("maxMarks", e.target.value)} />
              <Input label="Pass Marks" type="number" value={form.passMarks} onChange={(e) => set("passMarks", e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Start Date (optional)" type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
              <Input label="End Date (optional)" type="date" value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" loading={saving}>Save Changes</Button>
              <Button type="button" variant="secondary" onClick={() => router.push(`/teacher/exams/${id}`)}>Cancel</Button>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
