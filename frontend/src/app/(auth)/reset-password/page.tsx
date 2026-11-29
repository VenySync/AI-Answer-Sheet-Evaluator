"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { PasswordInput } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import * as authApi from "@/lib/auth";
import axios from "axios";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <div className="text-center">
        <p className="text-red-600 font-medium">Invalid or missing reset token.</p>
        <Link href="/forgot-password" className="text-primary-600 hover:underline mt-4 inline-block">
          Request a new link
        </Link>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const e2: typeof errors = {};
    if (!password || password.length < 8)
      e2.password = "Password must be at least 8 characters.";
    if (password !== confirmPassword)
      e2.confirmPassword = "Passwords do not match.";
    setErrors(e2);
    if (Object.keys(e2).length) return;

    setLoading(true);
    try {
      await authApi.resetPassword(token, password, confirmPassword);
      toast.success("Password reset! Please log in.");
      router.push("/login");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        toast.error(err.response?.data?.message ?? "Reset failed.");
      } else {
        toast.error("Reset failed.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <PasswordInput
        label="New password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        placeholder="At least 8 characters"
        hint="Must include uppercase, lowercase, number and special character."
      />
      <PasswordInput
        label="Confirm new password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={errors.confirmPassword}
        placeholder="Repeat new password"
      />
      <Button type="submit" fullWidth loading={loading} size="lg">
        Reset password
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Reset password</h1>
          <p className="text-gray-500 mt-1 text-sm">
            Enter your new password below.
          </p>
        </div>

        <div className="auth-card">
          <Suspense fallback={<div className="text-center text-sm text-gray-500">Loading…</div>}>
            <ResetPasswordForm />
          </Suspense>
          <p className="text-center text-sm text-gray-600 mt-6">
            <Link href="/login" className="text-primary-600 hover:underline">
              ← Back to login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
