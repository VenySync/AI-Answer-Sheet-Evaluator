"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/auth/DashboardLayout";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { listUsers } from "@/lib/adminApi";

export default function AdminDashboard() {
  const { user, loading } = useRequireAuth(["ADMIN"]);
  const [stats, setStats] = useState({
    total: 0,
    admins: 0,
    teachers: 0,
    students: 0,
    researchers: 0,
  });

  useEffect(() => {
    async function fetchStats() {
      try {
        const [all, admins, teachers, students, researchers] = await Promise.all([
          listUsers({ limit: 1 }),
          listUsers({ role: "ADMIN", limit: 1 }),
          listUsers({ role: "TEACHER", limit: 1 }),
          listUsers({ role: "STUDENT", limit: 1 }),
          listUsers({ role: "RESEARCHER", limit: 1 }),
        ]);
        setStats({
          total: all.data?.total ?? 0,
          admins: admins.data?.total ?? 0,
          teachers: teachers.data?.total ?? 0,
          students: students.data?.total ?? 0,
          researchers: researchers.data?.total ?? 0,
        });
      } catch {
        // stats remain zero
      }
    }
    if (!loading) fetchStats();
  }, [loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-primary-600" />
      </div>
    );
  }

  const statCards = [
    { label: "Total Users", value: stats.total, color: "text-blue-700 bg-blue-50 border-blue-200" },
    { label: "Admins", value: stats.admins, color: "text-red-700 bg-red-50 border-red-200" },
    { label: "Teachers", value: stats.teachers, color: "text-green-700 bg-green-50 border-green-200" },
    { label: "Students", value: stats.students, color: "text-yellow-700 bg-yellow-50 border-yellow-200" },
    { label: "Researchers", value: stats.researchers, color: "text-purple-700 bg-purple-50 border-purple-200" },
  ];

  return (
    <DashboardLayout
      title="Admin Dashboard"
      navItems={[
        { label: "Dashboard", href: "/admin/dashboard" },
        { label: "Users", href: "/admin/users" },
        { label: "Create User", href: "/admin/users/create" },
      ]}
    >
      <p className="text-sm text-gray-500 -mt-4 mb-6">
        Welcome, <strong>{user?.fullName}</strong>. Manage the system from here.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {statCards.map((s) => (
          <div
            key={s.label}
            className={`dashboard-card border flex flex-col items-center text-center ${s.color}`}
          >
            <span className="text-3xl font-bold">{s.value}</span>
            <span className="text-sm font-medium mt-1">{s.label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <Link href="/admin/users" className="dashboard-card hover:shadow-md transition-shadow">
          <div className="text-3xl mb-2">👥</div>
          <h3 className="font-semibold text-gray-900">Manage Users</h3>
          <p className="text-sm text-gray-500 mt-1">
            View, search, activate, deactivate and delete user accounts.
          </p>
        </Link>

        <Link href="/admin/users/create" className="dashboard-card hover:shadow-md transition-shadow">
          <div className="text-3xl mb-2">➕</div>
          <h3 className="font-semibold text-gray-900">Create User</h3>
          <p className="text-sm text-gray-500 mt-1">
            Add a new teacher, researcher, or admin account manually.
          </p>
        </Link>
      </div>
    </DashboardLayout>
  );
}
