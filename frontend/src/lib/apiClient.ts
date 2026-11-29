/**
 * Axios-based API client
 *
 * - Sends cookies (withCredentials) for HttpOnly cookie auth
 * - Also attaches Bearer token from memory if available (SPA fallback)
 * - Provides typed helper methods
 */

import axios, {
  AxiosInstance,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { ApiResponse } from "@/types";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // Send HttpOnly cookies
  headers: {
    "Content-Type": "application/json",
  },
});

// Token stored in memory (not localStorage) for XSS safety
let _memToken: string | null = null;

export function setMemoryToken(token: string | null) {
  _memToken = token;
}

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (_memToken) {
      config.headers.Authorization = `Bearer ${_memToken}`;
    }
    return config;
  }
);

apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear memory token on 401
      _memToken = null;
    }
    return Promise.reject(error);
  }
);

// ─── Typed request helpers ────────────────────────────────────────────────────

export async function post<T>(
  url: string,
  data?: unknown
): Promise<ApiResponse<T>> {
  const res = await apiClient.post<ApiResponse<T>>(url, data);
  return res.data;
}

export async function get<T>(url: string, params?: unknown): Promise<ApiResponse<T>> {
  const res = await apiClient.get<ApiResponse<T>>(url, { params });
  return res.data;
}

export async function patch<T>(
  url: string,
  data?: unknown
): Promise<ApiResponse<T>> {
  const res = await apiClient.patch<ApiResponse<T>>(url, data);
  return res.data;
}

export async function del<T>(url: string): Promise<ApiResponse<T>> {
  const res = await apiClient.delete<ApiResponse<T>>(url);
  return res.data;
}

export default apiClient;
