import { apiClient, setStoredToken } from "@/services/apiClient";
import type { ApiSuccessResponse, UserProfile } from "@/types/api";

interface AuthPayload {
  user: UserProfile;
  access_token: string;
  token_type: string;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  phone?: string;
  role?: "citizen" | "worker";
}

export async function registerRequest(payload: RegisterPayload): Promise<UserProfile> {
  const response = await apiClient.post<ApiSuccessResponse<AuthPayload>>("/auth/register", {
    ...payload,
    role: payload.role ?? "citizen",
  });
  setStoredToken(response.data.data.access_token);
  return response.data.data.user;
}

export async function loginRequest(email: string, password: string): Promise<UserProfile> {
  const response = await apiClient.post<ApiSuccessResponse<AuthPayload>>("/auth/login", {
    email,
    password,
  });
  setStoredToken(response.data.data.access_token);
  return response.data.data.user;
}

export async function fetchCurrentUser(): Promise<UserProfile> {
  const response = await apiClient.get<ApiSuccessResponse<{ user: UserProfile }>>("/auth/me");
  return response.data.data.user;
}

export async function logoutRequest(): Promise<void> {
  try {
    await apiClient.post("/auth/logout");
  } finally {
    setStoredToken(null);
  }
}
