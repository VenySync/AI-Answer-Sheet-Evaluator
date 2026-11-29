"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Input, PasswordInput } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import * as authApi from "@/lib/auth";
import { LANGUAGE_LABELS } from "@/types";
import { useRouter } from "next/navigation";
import axios from "axios";

const LANGUAGE_OPTIONS = Object.entries(LANGUAGE_LABELS).map(
  ([value, label]) => ({ value, label })
);

interface FormErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    preferredLanguage: "ENGLISH",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function validate(): boolean {
    const e: FormErrors = {};
    if (!form.fullName || form.fullName.trim().length < 2)
      e.fullName = "Full name must be at least 2 characters.";
    if (!form.email || !/\S+@\S+\.\S+/.test(form.email))
      e.email = "Valid email is required.";
    if (!form.password || form.password.length < 8)
      e.password = "Password must be at least 8 characters.";
    if (form.password !== form.confirmPassword)
      e.confirmPassword = "Passwords do not match.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      await authApi.register(form);
      toast.success("Account created! Redirecting…");
      router.push("/student/dashboard");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const serverErrors = err.response?.data?.errors;
        if (serverErrors && typeof serverErrors === "object") {
          setErrors(serverErrors as FormErrors);
        }
        toast.error(err.response?.data?.message ?? "Registration failed.");
      } else {
        toast.error("Registration failed.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-600 text-white text-2xl mb-4">
            📝
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Create account</h1>
          <p className="text-gray-500 mt-1 text-sm">
            Student registration — free and instant
          </p>
        </div>

        <div className="auth-card">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              label="Full name"
              type="text"
              autoComplete="name"
              value={form.fullName}
              onChange={(e) => set("fullName", e.target.value)}
              error={errors.fullName}
              placeholder="Your full name"
            />

            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              error={errors.email}
              placeholder="you@example.com"
            />

            <PasswordInput
              label="Password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              error={errors.password}
              placeholder="At least 8 characters"
              hint="Must include uppercase, lowercase, number and special character."
            />

            <PasswordInput
              label="Confirm password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => set("confirmPassword", e.target.value)}
              error={errors.confirmPassword}
              placeholder="Repeat your password"
            />

            <Select
              label="Preferred language"
              value={form.preferredLanguage}
              onChange={(e) => set("preferredLanguage", e.target.value)}
              options={LANGUAGE_OPTIONS}
            />

            <Button type="submit" fullWidth loading={loading} size="lg">
              Create account
            </Button>
          </form>

          <p className="text-center text-sm text-gray-600 mt-6">
            Already have an account?{" "}
            <Link href="/login" className="text-primary-600 font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
