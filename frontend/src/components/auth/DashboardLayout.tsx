"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { Role } from "@/types";
import toast from "react-hot-toast";

const roleBadgeColor: Record<Role, "blue" | "green" | "purple" | "yellow"> = {
  ADMIN: "blue",
  TEACHER: "green",
  RESEARCHER: "purple",
  STUDENT: "yellow",
};

interface NavItem {
  label: string;
  href: string;
}

interface DashboardLayoutProps {
  children: React.ReactNode;
  title: string;
  navItems?: NavItem[];
}

export function DashboardLayout({
  children,
  title,
  navItems = [],
}: DashboardLayoutProps) {
  const { user, logout } = useAuth();

  async function handleLogout() {
    await logout();
    toast.success("Signed out.");
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top nav */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-6">
              <Link href="/" className="font-bold text-primary-700 text-lg">
                📝 EvalAI
              </Link>
              <nav className="hidden sm:flex items-center gap-4">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="text-sm text-gray-600 hover:text-primary-700 font-medium"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="flex items-center gap-3">
              {user && (
                <>
                  <Badge color={roleBadgeColor[user.role]}>
                    {user.role}
                  </Badge>
                  <span className="text-sm text-gray-700 font-medium hidden sm:block">
                    {user.fullName}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleLogout}
                  >
                    Sign out
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">{title}</h1>
        {children}
      </main>

      <footer className="text-center text-xs text-gray-400 py-4">
        AI Answer Sheet Evaluator — Research System
      </footer>
    </div>
  );
}
