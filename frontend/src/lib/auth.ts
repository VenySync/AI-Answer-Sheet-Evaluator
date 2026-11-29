/**
 * Auth API functions
 * These call the backend REST endpoints and return typed results.
 */

import { post, get } from "./apiClient";
import { setMemoryToken } from "./apiClient";
import { AuthResponse, User, ApiResponse } from "@/types";

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  preferredLanguage?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export async function register(
  payload: RegisterPayload
): Promise<AuthResponse> {
  const res = await post<{ user: User; token: string }>(
    "/api/auth/register",
    payload
  );
  if (res.data?.token) setMemoryToken(res.data.token);
  return res as AuthResponse;
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const res = await post<{ user: User; token: string }>(
    "/api/auth/login",
    payload
  );
  if (res.data?.token) setMemoryToken(res.data.token);
  return res as AuthResponse;
}

export async function logout(): Promise<ApiResponse> {
  const res = await post("/api/auth/logout");
  setMemoryToken(null);
  return res;
}

export async function getMe(): Promise<ApiResponse<{ user: User }>> {
  return get<{ user: User }>("/api/auth/me");
}

export async function forgotPassword(email: string): Promise<ApiResponse> {
  return post("/api/auth/forgot-password", { email });
}

export async function resetPassword(
  token: string,
  password: string,
  confirmPassword: string
): Promise<ApiResponse> {
  return post("/api/auth/reset-password", { token, password, confirmPassword });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<ApiResponse> {
  return post("/api/auth/change-password", {
    currentPassword,
    newPassword,
    confirmPassword,
  });
}
