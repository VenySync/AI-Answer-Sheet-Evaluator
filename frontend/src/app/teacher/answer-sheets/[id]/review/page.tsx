"use client";

/**
 * /teacher/answer-sheets/[id]/review
 *
 * Smart redirect: creates a review if one doesn't exist yet,
 * then navigates to the review detail page at /teacher/reviews/[reviewId].
 */
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { createReview, getReviewBySheet } from "@/lib/reviewApi";

export default function CreateOrOpenReviewPage() {
  const { loading: authLoading } = useRequireAuth(["TEACHER", "ADMIN"]);
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sheetId = params.id;

  useEffect(() => {
    if (authLoading) return;

    async function go() {
      try {
        // Try to get existing review first
        const existing = await getReviewBySheet(sheetId);
        if (existing.success && existing.data) {
          router.replace(`/teacher/reviews/${existing.data.id}`);
          return;
        }
      } catch {
        // No existing review — create one
      }

      try {
        const created = await createReview(sheetId);
        if (created.success && created.data) {
          router.replace(`/teacher/reviews/${created.data.id}`);
        } else {
          router.replace(`/teacher/answer-sheets/${sheetId}/evaluation`);
        }
      } catch {
        router.replace(`/teacher/answer-sheets/${sheetId}/evaluation`);
      }
    }

    go();
  }, [authLoading, sheetId, router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-gray-500">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      <p className="text-sm">Opening review…</p>
    </div>
  );
}
