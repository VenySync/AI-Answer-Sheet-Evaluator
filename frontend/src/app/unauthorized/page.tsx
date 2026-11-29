"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ROLE_DASHBOARD } from "@/types";

export default function UnauthorizedPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center max-w-sm">
        <div className="text-6xl mb-4">🔒</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
        <p className="text-gray-600 mb-6">
          You do not have permission to view this page.
        </p>
        {user ? (
          <Link
            href={ROLE_DASHBOARD[user.role]}
            className="text-primary-600 hover:underline font-medium"
          >
            Go to your dashboard →
          </Link>
        ) : (
          <Link href="/login" className="text-primary-600 hover:underline font-medium">
            Log in →
          </Link>
        )}
      </div>
    </div>
  );
}
