import { apiClient } from "@/services/apiClient";
import type { ApiSuccessResponse } from "@/types/api";
import type { ComplaintStatusKey } from "@/components/ui/Badge";

export interface AdminOverviewCounts {
  total_complaints: number;
  pending: number;
  approved: number;
  assigned: number;
  in_progress: number;
  work_submitted: number;
  returned_for_correction: number;
  resolved: number;
  rejected: number;
  total_workers: number;
  available_workers: number;
}

export interface AdminOverviewData {
  counts: AdminOverviewCounts;
  charts: {
    by_category: Array<{ category: string; count: number }>;
    by_status: Array<{ status: string; count: number }>;
    monthly_trends: Array<{ month: string; total: number; resolved: number }>;
    worker_workload: Array<{
      worker_id: number;
      worker_name: string;
      active: number;
      completed: number;
      max_capacity: number;
    }>;
    road_vs_drainage: Array<{ name: string; count: number }>;
  };
}

export interface AdminComplaintRow {
  id: number;
  complaint_code: string;
  citizen_id: number;
  citizen_name?: string;
  citizen_email?: string;
  title: string;
  description: string;
  category: "road_repair" | "drainage" | "other";
  issue_type: string;
  priority: "low" | "medium" | "high" | "critical";
  severity: "low" | "medium" | "high" | "critical";
  status: ComplaintStatusKey;
  latitude: number;
  longitude: number;
  address: string | null;
  ward_or_zone: string | null;
  created_at: string | null;
  updated_at: string | null;
  resolved_at: string | null;
  active_assignment?: {
    id: number;
    worker_id: number;
    worker_name: string | null;
    assignment_status: string;
  } | null;
}

export interface AdminComplaintDetail extends AdminComplaintRow {
  citizen?: {
    id: number;
    full_name: string;
    email: string;
    phone: string | null;
  };
  images: Array<{
    id: number;
    image_type: string;
    original_filename: string | null;
    mime_type: string;
    caption: string | null;
    download_url: string;
    created_at: string | null;
  }>;
  status_history: Array<{
    id: number;
    previous_status: ComplaintStatusKey | null;
    new_status: ComplaintStatusKey;
    remarks: string | null;
    created_at: string | null;
  }>;
  repair_evidence: Array<{
    id: number;
    assignment_id: number;
    submitted_by_id: number;
    evidence_type: string;
    mime_type: string;
    notes: string | null;
    verification_status: string;
    verification_notes: string | null;
    created_at: string | null;
    download_url: string;
  }>;
  duplicate_attempts?: Array<{
    id: number;
    text_similarity_score: number;
    geo_distance_meters: number | null;
    combined_score: number;
    flagged_as_duplicate: boolean;
    created_at: string | null;
  }>;
  ml_classification?: {
    available: boolean;
    predicted_category: string | null;
    confidence: number;
    probabilities: Record<string, number>;
    is_uncertain: boolean;
    needs_admin_review: boolean;
    model_version: string;
    predicted_at: string;
    note: string;
  };
  priority_suggestion?: {
    suggested_priority: "low" | "medium" | "high" | "critical";
    rule_score: number;
    reasons: string[];
    is_system_suggestion: boolean;
    disclaimer: string;
  };
  related_complaints?: Array<{
    complaint_code: string;
    title: string;
    category: string;
    status: ComplaintStatusKey;
    location: string;
    distance_meters: number;
    similarity_percent: number;
    created_at: string | null;
    relationship_label: string;
  }>;
}

export interface AdminWorkerItem {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: "worker";
  is_active: boolean;
  department: string | null;
  employee_code: string | null;
  completed_assignments: number;
  availability: {
    availability_status: string;
    max_active_assignments: number;
    current_active_assignments: number;
    service_zone: string | null;
    specialization: string | null;
  } | null;
}

export interface RecommendedWorkerItem extends AdminWorkerItem {
  suitability_score: number;
  eligible: boolean;
  recommendation_reasons: string[];
}

export interface DuplicateAlertItem {
  id: number;
  source_complaint_code: string | null;
  matched_complaint_code: string | null;
  matched_title: string | null;
  matched_category: string | null;
  matched_status: ComplaintStatusKey | null;
  text_similarity_score: number;
  geo_distance_meters: number | null;
  combined_score: number;
  threshold_used: number;
  resolution_decision: string;
  created_at: string | null;
}

export interface SystemInfoData {
  app_name: string;
  app_version: string;
  api_version: string;
  environment: string;
  database_dialect: string;
  storage_backend: string;
  max_upload_mb: number;
  rate_limit_default: string;
  duplicate_threshold: number;
}

export async function fetchAdminOverview(params?: {
  start_date?: string;
  end_date?: string;
}): Promise<AdminOverviewData> {
  const response = await apiClient.get<ApiSuccessResponse<AdminOverviewData>>("/admin/overview", {
    params,
  });
  return response.data.data;
}

export async function fetchAdminComplaints(params?: {
  status?: string;
  category?: string;
  limit?: number;
  offset?: number;
}): Promise<AdminComplaintRow[]> {
  const response = await apiClient.get<ApiSuccessResponse<AdminComplaintRow[]>>("/complaints", {
    params: { limit: 100, ...params },
  });
  return response.data.data;
}

export async function fetchAdminComplaintDetail(
  complaintCode: string,
): Promise<AdminComplaintDetail> {
  const clean = encodeURIComponent(complaintCode.trim().toUpperCase());
  const response = await apiClient.get<ApiSuccessResponse<AdminComplaintDetail>>(
    `/complaints/${clean}`,
  );
  return response.data.data;
}

export async function reviewAdminComplaint(
  complaintCode: string,
  payload: { decision: "approve" | "reject"; remarks?: string; priority?: string },
): Promise<AdminComplaintRow> {
  const clean = encodeURIComponent(complaintCode.trim().toUpperCase());
  const response = await apiClient.post<ApiSuccessResponse<AdminComplaintRow>>(
    `/complaints/${clean}/review`,
    payload,
  );
  return response.data.data;
}

export async function verifyAdminWork(
  complaintCode: string,
  payload: { decision: "approve" | "return"; remarks?: string },
): Promise<AdminComplaintRow> {
  const clean = encodeURIComponent(complaintCode.trim().toUpperCase());
  const response = await apiClient.post<ApiSuccessResponse<AdminComplaintRow>>(
    `/complaints/${clean}/verify`,
    payload,
  );
  return response.data.data;
}

export async function fetchAdminWorkers(): Promise<AdminWorkerItem[]> {
  const response = await apiClient.get<ApiSuccessResponse<AdminWorkerItem[]>>("/workers");
  return response.data.data;
}

export interface WorkerProgressItem {
  worker_id: number;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  specialization: string;
  service_zone: string | null;
  availability_status: string;
  current_active_assignments: number;
  max_active_assignments: number;
  metrics: {
    assigned: number;
    in_progress: number;
    work_submitted: number;
    returned_for_correction: number;
    completed: number;
    total_handled: number;
    completion_rate: number;
  };
  active_tasks: Array<{
    assignment_id: number;
    complaint_code: string;
    title: string;
    category: string;
    priority: string;
    status: ComplaintStatusKey;
    address: string | null;
    assigned_at: string | null;
    started_at: string | null;
  }>;
}

export async function fetchWorkersProgress(): Promise<WorkerProgressItem[]> {
  const response = await apiClient.get<ApiSuccessResponse<WorkerProgressItem[]>>(
    "/workers/progress",
  );
  return response.data.data;
}

export async function fetchRecommendedWorkers(category: string): Promise<RecommendedWorkerItem[]> {
  const response = await apiClient.get<ApiSuccessResponse<RecommendedWorkerItem[]>>(
    "/workers/recommended",
    { params: { category } },
  );
  return response.data.data;
}

export async function createAdminWorker(payload: {
  full_name: string;
  email: string;
  confirm_email?: string;
  password: string;
  phone?: string;
  department?: string;
  employee_code?: string;
  service_zone?: string;
  specialization: "road_repair" | "drainage" | "general";
  max_active_assignments: number;
}): Promise<AdminWorkerItem> {
  const response = await apiClient.post<ApiSuccessResponse<AdminWorkerItem>>("/workers", payload);
  return response.data.data;
}

export async function updateAdminWorker(
  workerId: number,
  payload: {
    full_name?: string;
    phone?: string;
    department?: string;
    service_zone?: string;
    specialization?: "road_repair" | "drainage" | "general";
    max_active_assignments?: number;
  },
): Promise<AdminWorkerItem> {
  const response = await apiClient.patch<ApiSuccessResponse<AdminWorkerItem>>(
    `/workers/${workerId}`,
    payload,
  );
  return response.data.data;
}

export async function toggleAdminWorkerStatus(
  workerId: number,
  isActive: boolean,
): Promise<AdminWorkerItem> {
  const response = await apiClient.patch<ApiSuccessResponse<AdminWorkerItem>>(
    `/workers/${workerId}/status`,
    { is_active: isActive },
  );
  return response.data.data;
}

export async function resetAdminWorkerPassword(
  workerId: number,
  newPassword: string,
): Promise<void> {
  await apiClient.post(`/workers/${workerId}/reset-password`, { new_password: newPassword });
}

export async function assignComplaintToWorkerApi(payload: {
  complaint_code: string;
  worker_id: number;
  instructions?: string;
}): Promise<void> {
  await apiClient.post("/assignments", payload);
}

export async function reassignComplaintToWorkerApi(
  assignmentId: number,
  payload: {
    new_worker_id: number;
    reason?: string;
    instructions?: string;
  },
): Promise<void> {
  await apiClient.post(`/assignments/${assignmentId}/reassign`, payload);
}

export async function cancelWorkerAssignmentApi(
  assignmentId: number,
  reason: string,
): Promise<void> {
  await apiClient.post(`/assignments/${assignmentId}/cancel`, { reason });
}

export async function fetchDuplicateAlerts(): Promise<DuplicateAlertItem[]> {
  const response = await apiClient.get<ApiSuccessResponse<DuplicateAlertItem[]>>(
    "/admin/duplicate-alerts",
  );
  return response.data.data;
}

export async function fetchSystemInfo(): Promise<SystemInfoData> {
  const response = await apiClient.get<ApiSuccessResponse<SystemInfoData>>("/admin/system-info");
  return response.data.data;
}

export async function downloadAdminFile(
  path: string,
  filename: string,
  params?: Record<string, string | number>,
): Promise<void> {
  const response = await apiClient.get<Blob>(path, { params, responseType: "blob" });
  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
