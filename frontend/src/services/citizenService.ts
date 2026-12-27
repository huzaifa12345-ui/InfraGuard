import { apiClient, setStoredToken } from "@/services/apiClient";
import type { ApiSuccessResponse, UserProfile } from "@/types/api";
import type { ComplaintStatusKey } from "@/components/ui/Badge";

export interface CitizenComplaint {
  id: number;
  complaint_code: string;
  citizen_id: number;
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
  resolved_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface CitizenComplaintImage {
  id: number;
  complaint_id: number;
  image_type: string;
  original_filename: string | null;
  mime_type: string;
  file_size_bytes: number;
  caption: string | null;
  download_url: string;
  created_at: string | null;
}

export interface CitizenStatusHistoryItem {
  id: number;
  previous_status: ComplaintStatusKey | null;
  new_status: ComplaintStatusKey;
  remarks: string | null;
  created_at: string | null;
}

export interface CitizenApprovedEvidence {
  id: number;
  assignment_id: number;
  evidence_type: string;
  mime_type: string;
  notes: string | null;
  verified_at: string | null;
  download_url: string;
}

export interface CitizenComplaintDetail extends CitizenComplaint {
  images: CitizenComplaintImage[];
  status_history: CitizenStatusHistoryItem[];
  repair_evidence: CitizenApprovedEvidence[];
}

export interface DuplicateCheckPayload {
  title: string;
  description: string;
  category: "road_repair" | "drainage" | "other";
  issue_type: string;
  priority: "low" | "medium" | "high" | "critical";
  latitude: number;
  longitude: number;
  address?: string;
  ward_or_zone?: string;
}

export interface DuplicateCheckResult {
  is_duplicate: boolean;
  matched_complaint_code: string | null;
  matched_status: ComplaintStatusKey | null;
  matched_category: string | null;
  combined_score: number;
  similarity_percent?: number;
  geo_distance_meters: number | null;
  tracking_url?: string | null;
  reason?: string | null;
  message: string;
}

export interface CitizenNotification {
  id: number;
  user_id: number;
  complaint_id: number | null;
  title: string;
  message: string;
  notification_type: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string | null;
}

export async function fetchMyComplaints(params?: {
  status?: string;
  category?: string;
  limit?: number;
  offset?: number;
}): Promise<CitizenComplaint[]> {
  const response = await apiClient.get<ApiSuccessResponse<CitizenComplaint[]>>("/complaints", {
    params,
  });
  return response.data.data;
}

export async function fetchComplaintDetail(
  complaintCode: string,
): Promise<CitizenComplaintDetail> {
  const clean = encodeURIComponent(complaintCode.trim().toUpperCase());
  const response = await apiClient.get<ApiSuccessResponse<CitizenComplaintDetail>>(
    `/complaints/${clean}`,
  );
  return response.data.data;
}

export async function checkComplaintDuplicate(
  payload: DuplicateCheckPayload,
): Promise<DuplicateCheckResult> {
  const response = await apiClient.post<ApiSuccessResponse<DuplicateCheckResult>>(
    "/complaints/check-duplicate",
    payload,
  );
  return response.data.data;
}

export async function submitCitizenComplaint(
  payload: DuplicateCheckPayload,
  files: File[],
  onUploadProgress?: (percent: number) => void,
): Promise<CitizenComplaintDetail> {
  const formData = new FormData();
  formData.append("title", payload.title);
  formData.append("description", payload.description);
  formData.append("category", payload.category);
  formData.append("issue_type", payload.issue_type);
  formData.append("priority", payload.priority);
  formData.append("latitude", String(payload.latitude));
  formData.append("longitude", String(payload.longitude));
  if (payload.address) formData.append("address", payload.address);
  if (payload.ward_or_zone) formData.append("ward_or_zone", payload.ward_or_zone);
  for (const file of files) {
    formData.append("images", file);
  }

  const response = await apiClient.post<ApiSuccessResponse<CitizenComplaintDetail>>(
    "/complaints",
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (evt) => {
        if (evt.total && onUploadProgress) {
          onUploadProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    },
  );
  return response.data.data;
}

export async function fetchPrivateImageBlobUrl(apiRelativePath: string): Promise<string> {
  const cleanPath = apiRelativePath.startsWith("/api/v1")
    ? apiRelativePath.replace(/^\/api\/v1/, "")
    : apiRelativePath;
  const response = await apiClient.get<Blob>(cleanPath, { responseType: "blob" });
  return URL.createObjectURL(response.data);
}

export async function downloadComplaintPdf(complaintCode: string): Promise<void> {
  const clean = encodeURIComponent(complaintCode.trim().toUpperCase());
  const response = await apiClient.get<Blob>(`/reports/complaints/${clean}.pdf`, {
    responseType: "blob",
  });
  const blobUrl = URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `${complaintCode.toUpperCase()}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export async function fetchMyNotifications(unreadOnly = false): Promise<CitizenNotification[]> {
  const response = await apiClient.get<ApiSuccessResponse<CitizenNotification[]>>(
    "/notifications",
    { params: { unread_only: unreadOnly } },
  );
  return response.data.data;
}

export async function markNotificationRead(notificationId: number): Promise<CitizenNotification> {
  const response = await apiClient.patch<ApiSuccessResponse<CitizenNotification>>(
    `/notifications/${notificationId}/read`,
  );
  return response.data.data;
}

export async function markAllNotificationsRead(): Promise<number> {
  const response = await apiClient.post<ApiSuccessResponse<{ marked_read: number }>>(
    "/notifications/read-all",
  );
  return response.data.data.marked_read;
}

export async function updateMyProfile(payload: {
  full_name?: string;
  phone?: string;
}): Promise<UserProfile> {
  const response = await apiClient.patch<ApiSuccessResponse<{ user: UserProfile }>>(
    "/auth/me",
    payload,
  );
  return response.data.data.user;
}

export async function changeMyPassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<void> {
  const response = await apiClient.post<ApiSuccessResponse<{ access_token: string }>>(
    "/auth/change-password",
    payload,
  );
  setStoredToken(response.data.data.access_token);
}

export async function requestPasswordReset(email: string): Promise<{
  reset_requested: boolean;
  dev_reset_token?: string;
}> {
  const response = await apiClient.post<
    ApiSuccessResponse<{ reset_requested: boolean; dev_reset_token?: string }>
  >("/auth/password-reset/request", { email });
  return response.data.data;
}

export interface PhotoAnalysisSuggestion {
  category: "road_repair" | "drainage" | "other";
  issue_type: string;
  priority: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  confidence: number;
  visual_signals: string[];
  note: string;
}

export async function analyzePhotoForComplaint(
  image: File,
  options?: { category?: string; issue_type?: string; variant?: number },
): Promise<PhotoAnalysisSuggestion> {
  const form = new FormData();
  form.append("image", image);
  if (options?.category) form.append("category", options.category);
  if (options?.issue_type) form.append("issue_type", options.issue_type);
  if (options?.variant !== undefined) form.append("variant", String(options.variant));

  const response = await apiClient.post<ApiSuccessResponse<PhotoAnalysisSuggestion>>(
    "/ml/analyze-image",
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data;
}

export async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  await apiClient.post("/auth/password-reset/confirm", {
    token,
    new_password: newPassword,
  });
}
