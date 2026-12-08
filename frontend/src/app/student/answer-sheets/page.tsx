"use client";
import { useState, useEffect, useCallback } from "react";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import * as answerSheetApi from "@/lib/answerSheetApi";
import toast from "react-hot-toast";
import axios from "axios";
import Link from "next/link";

const STATUS_COLORS: Record<string, "yellow" | "blue" | "green" | "red"> = {
  PENDING: "yellow",
  PROCESSING: "blue",
  PROCESSED: "green",
  FAILED: "red",
};

function formatBytes(bytes: string): string {
  const n = parseInt(bytes, 10);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function StudentAnswerSheetsPage() {
  const { loading: authLoading } = useRequireAuth(["STUDENT"]);
  const [sheets, setSheets] = useState<answerSheetApi.AnswerSheet[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchSheets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await answerSheetApi.listAnswerSheets({ limit: 50 });
      setSheets(res.data?.answerSheets ?? []);
    } catch {
      toast.error("Failed to load submissions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) fetchSheets();
  }, [authLoading, fetchSheets]);

  async function handleDelete(id: string) {
    if (!confirm("Delete this submission?")) return;
    try {
      await answerSheetApi.deleteAnswerSheet(id);
      toast.success("Submission deleted.");
      fetchSheets();
    } catch (err: unknown) {
      if (axios.isAxiosError(err))
        toast.error(err.response?.data?.message ?? "Failed.");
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
      title="My Submissions"
      navItems={[
        { label: "Dashboard", href: "/student/dashboard" },
        { label: "My Submissions", href: "/student/answer-sheets" },
        { label: "Upload", href: "/student/answer-sheets/upload" },
      ]}
    >
      <div className="flex justify-between items-center mb-6">
        <p className="text-sm text-gray-500">{sheets.length} submission(s)</p>
        <Link href="/student/answer-sheets/upload">
          <Button>+ Upload Answer Sheet</Button>
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-8 text-gray-400">Loading...</div>
      ) : sheets.length === 0 ? (
        <div className="text-center py-12 dashboard-card">
          <p className="text-gray-500 mb-4">No submissions yet.</p>
          <Link href="/student/answer-sheets/upload">
            <Button>Upload Your First Answer Sheet</Button>
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
              <tr>
                <th className="px-4 py-3 text-left">Exam</th>
                <th className="px-4 py-3 text-left">File</th>
                <th className="px-4 py-3 text-left">Size</th>
                <th className="px-4 py-3 text-left">Pages</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Submitted</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sheets.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {s.exam?.title ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-600 max-w-xs truncate">
                    {s.originalFilename}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {formatBytes(s.fileSizeBytes)}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {s.pageCount ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={STATUS_COLORS[s.uploadStatus]}>
                      {s.uploadStatus}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {new Date(s.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    {s.uploadStatus === "PENDING" && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleDelete(s.id)}
                      >
                        Delete
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardLayout>
  );
}
