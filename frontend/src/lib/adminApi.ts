import { get, post, patch, del } from "./apiClient";
import { User, PaginatedUsers, ApiResponse } from "@/types";

export interface ListUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  isActive?: boolean;
}

export async function listUsers(
  params: ListUsersParams = {}
): Promise<ApiResponse<PaginatedUsers>> {
  return get<PaginatedUsers>("/api/admin/users", params);
}

export async function getUser(id: string): Promise<ApiResponse<{ user: User }>> {
  return get<{ user: User }>(`/api/admin/users/${id}`);
}

export interface CreateUserPayload {
  fullName: string;
  email: string;
  password: string;
  role: string;
  preferredLanguage: string;
}

export async function createUser(
  payload: CreateUserPayload
): Promise<ApiResponse<{ user: User }>> {
  return post<{ user: User }>("/api/admin/users", payload);
}

export async function updateUser(
  id: string,
  payload: Partial<{ fullName: string; preferredLanguage: string }>
): Promise<ApiResponse<{ user: User }>> {
  return patch<{ user: User }>(`/api/admin/users/${id}`, payload);
}

export async function changeRole(
  id: string,
  role: string
): Promise<ApiResponse<{ user: User }>> {
  return patch<{ user: User }>(`/api/admin/users/${id}/role`, { role });
}

export async function changeStatus(
  id: string,
  isActive: boolean
): Promise<ApiResponse<{ user: User }>> {
  return patch<{ user: User }>(`/api/admin/users/${id}/status`, { isActive });
}

export async function deleteUser(id: string): Promise<ApiResponse> {
  return del(`/api/admin/users/${id}`);
}
