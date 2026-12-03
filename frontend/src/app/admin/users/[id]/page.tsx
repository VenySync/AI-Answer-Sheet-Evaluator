"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { User, Role } from "@/types";
import * as adminApi from "@/lib/adminApi";
import axios from "axios";

const ROLE_COLORS: Record<Role, "blue" | "green" | "purple" | "yellow"> = {
  ADMIN: "blue",
  TEACHER: "green",
  RESEARCHER: "purple",
  STUDENT: "yellow",
};

const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin" },
  { value: "TEACHER", label: "Teacher" },
  { value: "STUDENT", label: "Student" },
  { value: "RESEARCHER", label: "Researcher" },
];

export default function AdminUserDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { loading: authLoading } = useRequireAuth(["ADMIN"]);

  const [user, setUser] = useState<User | null>(null);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [newRole, setNewRole] = useState("");
  const [roleLoading, setRoleLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    adminApi
      .getUser(id)
      .then((res) => {
        setUser(res.data?.user ?? null);
        setNewRole(res.data?.user?.role ?? "");
      })
      .catch(() => toast.error("User not found."))
      .finally(() => setFetchLoading(false));
  }, [id, authLoading]);

  async function handleRoleChange() {
    if (!user || newRole === user.role) return;
    setRoleLoading(true);
    try {
      const res = await adminApi.changeRole(id, newRole);
      setUser(res.data?.user ?? null);
      toast.success("Role updated.");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
    } finally {
      setRoleLoading(false);
    }
  }

  async function handleToggleStatus() {
    if (!user) return;
    try {
      const res = await adminApi.changeStatus(id, !user.isActive);
      setUser(res.data?.user ?? null);
      toast.success(`User ${user.isActive ? "deactivated" : "activated"}.`);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
    }
  }

  async function handleDelete() {
    if (!confirm(`Delete ${user?.fullName}? This cannot be undone.`)) return;
    setDeleteLoading(true);
    try {
      await adminApi.deleteUser(id);
      toast.success("User deleted.");
      router.push("/admin/users");
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) toast.error(err.response?.data?.message ?? "Failed.");
      setDeleteLoading(false);
    }
  }

  if (authLoading || fetchLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <DashboardLayout title="User Not Found" navItems={[{ label: "Users", href: "/admin/users" }]}>
        <p className="text-gray-500">The requested user was not found.</p>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="User Details"
      navItems={[
        { label: "Dashboard", href: "/admin/dashboard" },
        { label: "Users", href: "/admin/users" },
      ]}
    >
      <div className="max-w-2xl space-y-6">
        {/* Profile card */}
        <div className="dashboard-card">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-bold text-gray-900">{user.fullName}</h2>
              <p className="text-gray-500 text-sm">{user.email}</p>
            </div>
            <div className="flex gap-2">
              <Badge color={ROLE_COLORS[user.role]}>{user.role}</Badge>
              <Badge color={user.isActive ? "green" : "red"}>
                {user.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 mt-5 text-sm">
            <dt className="text-gray-500">ID</dt>
            <dd className="font-mono text-xs text-gray-700 truncate">{user.id}</dd>
            <dt className="text-gray-500">Preferred Language</dt>
            <dd>{user.preferredLanguage}</dd>
            <dt className="text-gray-500">Joined</dt>
            <dd>{new Date(user.createdAt).toLocaleString()}</dd>
            <dt className="text-gray-500">Last Updated</dt>
            <dd>{new Date(user.updatedAt).toLocaleString()}</dd>
          </dl>
        </div>

        {/* Change role */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-800 mb-3">Change Role</h3>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <Select
                label="New role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                options={ROLE_OPTIONS}
              />
            </div>
            <Button
              onClick={handleRoleChange}
              loading={roleLoading}
              disabled={newRole === user.role}
            >
              Update Role
            </Button>
          </div>
        </div>

        {/* Actions */}
        <div className="dashboard-card flex gap-3 flex-wrap">
          <Button
            variant={user.isActive ? "danger" : "primary"}
            onClick={handleToggleStatus}
          >
            {user.isActive ? "Deactivate Account" : "Activate Account"}
          </Button>
          <Button
            variant="danger"
            onClick={handleDelete}
            loading={deleteLoading}
          >
            Delete User
          </Button>
          <Button variant="secondary" onClick={() => router.push("/admin/users")}>
            ← Back to Users
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
