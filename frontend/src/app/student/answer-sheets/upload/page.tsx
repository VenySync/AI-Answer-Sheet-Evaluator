"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import * as answerSheetApi from "@/lib/answerSheetApi";
import * as examApi from "@/lib/examApi";
import toast from "react-hot-toast";
import axios from "axios";

export default function UploadAnswerSheetPage() {
  const router = useRouter();
  const { loading: authLoading } = useRequireAuth(["STUDENT"]);
  const [exams, setExams] = useState<examApi.Exam[]>([]);
  const [examId, setExamId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (authLoading) return;
    examApi
      .listExams({ status: "PUBLISHED", limit: 100 })
      .then((res) => {
        const list = res.data?.exams ?? [];
        setExams(list);
        if (list.length) setExamId(list[0].id);
      })
      .catch(() => toast.error("Failed to load exams."));
  }, [authLoading]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) {
      // Client-side file type check
      const ext = f.name.split(".").pop()?.toLowerCase();
      if (!["pdf", "jpg", "jpeg", "png"].includes(ext ?? "")) {
        toast.error("Only PDF, JPG, and PNG files are supported.");
        return;
      }
      setFile(f);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      toast.error("Please select a file.");
      return;
    }
    if (!examId) {
      toast.error("Please select an exam.");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      await answerSheetApi.uploadAnswerSheet(examId, file, setUploadProgress);
      toast.success("Answer sheet uploaded successfully!");
      router.push("/student/answer-sheets");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        toast.error(err.response?.data?.message ?? "Upload failed.");
      } else {
        toast.error("Upload failed.");
      }
    } finally {
      setUploading(false);
      setUploadProgress(0);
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
      title="Upload Answer Sheet"
      navItems={[
        { label: "Dashboard", href: "/student/dashboard" },
        { label: "My Submissions", href: "/student/answer-sheets" },
        { label: "Upload", href: "/student/answer-sheets/upload" },
      ]}
    >
      <div className="max-w-2xl">
        <div className="dashboard-card">
          {exams.length === 0 ? (
            <p className="text-gray-500">
              No published exams available. Please check back later.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <Select
                label="Select Exam"
                value={examId}
                onChange={(e) => setExamId(e.target.value)}
                options={exams.map((ex) => ({
                  value: ex.id,
                  label: `${ex.title} (${ex.academicYear})`,
                }))}
              />

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Answer Sheet File
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-primary-500 transition-colors"
                >
                  {file ? (
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {file.name}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {(file.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                      <button
                        type="button"
                        className="text-xs text-primary-600 hover:underline mt-2"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p className="text-gray-600 text-sm">
                        Click to select a file or drag and drop
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Supported: PDF, JPG, PNG (max 20 MB)
                      </p>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {uploading && (
                <div>
                  <div className="flex items-center justify-between text-sm text-gray-600 mb-1">
                    <span>Uploading...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-primary-600 h-2 rounded-full transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <Button type="submit" loading={uploading} disabled={!file}>
                  Upload
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => router.push("/student/answer-sheets")}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </div>

        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-gray-700">
          <p className="font-medium text-gray-900 mb-1">Upload Guidelines:</p>
          <ul className="list-disc list-inside space-y-1 text-xs">
            <li>Only PDF, JPG, or PNG files are accepted.</li>
            <li>Maximum file size: 20 MB.</li>
            <li>You can only upload once per exam.</li>
            <li>You can delete and re-upload before processing starts.</li>
          </ul>
        </div>
      </div>
    </DashboardLayout>
  );
}
