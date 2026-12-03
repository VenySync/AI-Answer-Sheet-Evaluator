"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Input, PasswordInput } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import * as adminApi from "@/lib/adminApi";
import axios from "axios";

const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin" },
  { value: "TEACHER", label: "Teacher" },
  { value: "STUDENT", label: "Student" },
  { value: "RESEARCHER", label: "Researcher" },
];

const LANGUAGE_OPTIONS = [
  { value: "ENGLISH", label: "English" },
  { value: "TAMIL", label: "தமிழ் (Tamil)" },
  { value: "SINHALA", label: "සිංහල (Sinhala)" },
];

interface FormErrors {
  fullName?: string;
  email?: string;
  password?: string;
}

export default function CreateUserPage() {
  const router = useRouter();
  const { loading: authLoading } = useRequireAuth(["ADMIN"]);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "TEACHER",
    preferredLanguage: "ENGLISH",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: FormErrors = {};
    if (!form.fullName || form.fullName.length < 2)
      errs.fullName = "Name must be at least 2 characters.";
    if (!form.email || !/\S+@\S+\.\S+/.test(form.email))
      errs.email = "Valid email required.";
    if (!form.password || form.password.length < 8)
      errs.password = "Password must be at least 8 characters.";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      await adminApi.createUser(form);
      toast.success("User created successfully.");
      router.push("/admin/users");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const serverErrors = err.response?.data?.errors;
        if (serverErrors) setErrors(serverErrors as FormErrors);
        toast.error(err.response?.data?.message ?? "Failed to create user.");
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
      title="Create User"
      navItems={[
        { label: "Dashboard", href: "/admin/dashboard" },
        { label: "Users", href: "/admin/users" },
        { label: "Create User", href: "/admin/users/create" },
      ]}
    >
      <div className="max-w-lg">
        <div className="dashboard-card">
          <form onSubmit={handleSubmit} className="space-y-5">
            <Input
              label="Full name"
              value={form.fullName}
              onChange={(e) => set("fullName", e.target.value)}
              error={errors.fullName}
              placeholder="e.g. Dr. Priya Sharma"
            />

            <Input
              label="Email address"
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              error={errors.email}
              placeholder="user@example.com"
            />

            <PasswordInput
              label="Password"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              error={errors.password}
              hint="At least 8 characters with uppercase, number and special character."
            />

            <Select
              label="Role"
              value={form.role}
              onChange={(e) => set("role", e.target.value)}
              options={ROLE_OPTIONS}
            />

            <Select
              label="Preferred language"
              value={form.preferredLanguage}
              onChange={(e) => set("preferredLanguage", e.target.value)}
              options={LANGUAGE_OPTIONS}
            />

            <div className="flex gap-3 pt-2">
              <Button type="submit" loading={loading}>
                Create User
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => router.push("/admin/users")}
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
