"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import * as examApi from "@/lib/examApi";
import toast from "react-hot-toast";

const STATUS_COLORS: Record<string, "blue" | "green" | "yellow" | "red"> = {
  DRAFT: "yellow",
  PUBLISHED: "green",
  COMPLETED: "blue",
  ARCHIVED: "red",
};

export default function TeacherExamsPage() {
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const [exams, setExams] = useState<examApi.Exam[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchExams = useCallback(async () => {
    setLoading(true);
    try {
      const res = await examApi.listExams({ limit: 50 });
      setExams(res.data?.exams ?? []);
    } catch {
      toast.error("Failed to load exams.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) fetchExams();
  }, [authLoading, fetchExams]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  return (
    <DashboardLayout
      title="My Exams"
      navItems={[
        { label: "Dashboard", href: "/teacher/dashboard" },
        { label: "Exams", href: "/teacher/exams" },
      ]}
    >
      <div className="flex justify-between items-center mb-6">
        <p className="text-sm text-gray-500">{exams.length} exam(s) found</p>
        <Link href="/teacher/exams/create">
          <Button>+ Create Exam</Button>
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-8 text-gray-400">Loading...</div>
      ) : exams.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <p className="text-lg mb-4">No exams yet.</p>
          <Link href="/teacher/exams/create">
            <Button>Create Your First Exam</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {exams.map((exam) => (
            <Link key={exam.id} href={`/teacher/exams/${exam.id}`}>
              <div className="dashboard-card hover:shadow-md transition-shadow cursor-pointer">
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-semibold text-gray-900 text-lg">
                    {exam.title}
                  </h3>
                  <Badge color={STATUS_COLORS[exam.status]}>{exam.status}</Badge>
                </div>
                <p className="text-sm text-gray-600 mb-3 line-clamp-2">
                  {exam.description || "No description"}
                </p>
                <dl className="text-xs text-gray-500 space-y-1">
                  <div className="flex justify-between">
                    <dt>Subject:</dt>
                    <dd className="font-medium">{exam.subject?.name}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Year:</dt>
                    <dd className="font-medium">{exam.academicYear}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Duration:</dt>
                    <dd className="font-medium">{exam.durationMinutes} min</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Max Marks:</dt>
                    <dd className="font-medium">{exam.maxMarks}</dd>
                  </div>
                </dl>
              </div>
            </Link>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
