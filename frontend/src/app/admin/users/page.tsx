"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { User, Role } from "@/types";
import * as adminApi from "@/lib/adminApi";
import axios from "axios";

const ROLE_COLORS: Record<Role, "blue" | "green" | "purple" | "yellow"> = {
  ADMIN: "blue",
  TEACHER: "green",
  RESEARCHER: "purple",
  STUDENT: "yellow",
};

export default function AdminUsersPage() {
  const { loading: authLoading } = useRequireAuth(["ADMIN"]);
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [fetchLoading, setFetchLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
    setFetchLoading(true);
    try {
      const res = await adminApi.listUsers({
        page,
        limit: 15,
        search: search || undefined,
        role: roleFilter || undefined,
      });
      if (res.data) {
        setUsers(res.data.users);
        setTotal(res.data.total);
        setTotalPages(res.data.totalPages);
      }
    } catch {
      toast.error("Failed to load users.");
    } finally {
      setFetchLoading(false);
    }
  }, [page, search, roleFilter]);

  useEffect(() => {
    if (!authLoading) fetchUsers();
  }, [fetchUsers, authLoading]);

  async function handleToggleStatus(user: User) {
    try {
      await adminApi.changeStatus(user.id, !user.isActive);
      toast.success(`User ${user.isActive ? "deactivated" : "activated"}.`);
      fetchUsers();
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        toast.error(err.response?.data?.message ?? "Action failed.");
      }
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
      title="User Management"
      navItems={[
        { label: "Dashboard", href: "/admin/dashboard" },
        { label: "Users", href: "/admin/users" },
        { label: "Create User", href: "/admin/users/create" },
      ]}
    >
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="flex-1">
          <Input
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="">All roles</option>
          <option value="ADMIN">Admin</option>
          <option value="TEACHER">Teacher</option>
          <option value="STUDENT">Student</option>
          <option value="RESEARCHER">Researcher</option>
        </select>
        <Link href="/admin/users/create">
          <Button>+ Create User</Button>
        </Link>
      </div>

      <p className="text-sm text-gray-500 mb-3">{total} user{total !== 1 ? "s" : ""} found</p>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
            <tr>
              <th className="px-4 py-3 text-left">Name</th>
              <th className="px-4 py-3 text-left">Email</th>
              <th className="px-4 py-3 text-left">Role</th>
              <th className="px-4 py-3 text-left">Language</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-left">Joined</th>
              <th className="px-4 py-3 text-left">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {fetchLoading ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-gray-400">
                  Loading…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-gray-400">
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{u.fullName}</td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <Badge color={ROLE_COLORS[u.role]}>{u.role}</Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.preferredLanguage}</td>
                  <td className="px-4 py-3">
                    <Badge color={u.isActive ? "green" : "red"}>
                      {u.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 flex items-center gap-2">
                    <Link href={`/admin/users/${u.id}`}>
                      <Button variant="secondary" size="sm">View</Button>
                    </Link>
                    <Button
                      variant={u.isActive ? "danger" : "primary"}
                      size="sm"
                      onClick={() => handleToggleStatus(u)}
                    >
                      {u.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            ← Previous
          </Button>
          <span className="text-sm text-gray-600">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next →
          </Button>
        </div>
      )}
    </DashboardLayout>
  );
}
