export type Role = "ADMIN" | "TEACHER" | "STUDENT" | "RESEARCHER";
export type Language = "ENGLISH" | "TAMIL" | "SINHALA";

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  preferredLanguage: Language;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data?: {
    user: User;
    token: string;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Record<string, string[]> | string[];
}

export interface PaginatedUsers {
  users: User[];
  total: number;
  page: number;
  totalPages: number;
}

export const ROLE_DASHBOARD: Record<Role, string> = {
  ADMIN: "/admin/dashboard",
  TEACHER: "/teacher/dashboard",
  STUDENT: "/student/dashboard",
  RESEARCHER: "/researcher/dashboard",
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  ENGLISH: "English",
  TAMIL: "தமிழ்",
  SINHALA: "සිංහල",
};
