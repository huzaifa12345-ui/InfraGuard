/** Shared TypeScript interfaces matching the InfraGuard v1 REST API contract. */

export type UserRole = "citizen" | "admin" | "worker";

export interface ApiMeta {
  timestamp: string;
  version: string;
  count?: number;
  limit?: number;
  offset?: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
  meta: ApiMeta;
}

export interface HealthData {
  status: "healthy" | "unhealthy";
  service: string;
  app_version: string;
  environment: string;
  database: {
    status: string;
    dialect: string;
  };
  storage_backend: string;
}

export interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  is_verified: boolean;
  department: string | null;
  employee_code: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface AnalyticsSummary {
  total_complaints: number;
  by_status: Record<string, number>;
  by_category: Record<string, number>;
}
