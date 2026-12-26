import { apiClient } from "@/services/apiClient";
import type { ApiSuccessResponse } from "@/types/api";
import type { ComplaintStatusKey } from "@/components/ui/Badge";

export interface WorkerComplaintSummary {
  id: number;
  complaint_code: string;
  title: string;
  description: string;
  category: "road_repair" | "drainage" | "other";
  issue_type: string;
  priority: "low" | "medium" | "high" | "critical";
  status: ComplaintStatusKey;
  latitude: number;
  longitude: number;
  address: string | null;
  ward_or_zone: string | null;
  created_at: string | null;
  resolved_at: string | null;
}

export interface WorkerAssignmentRow {
  id: number;
  complaint_id: number;
  worker_id: number;
  assigned_by_id: number;
  assignment_status: string;
  instructions: string | null;
  due_date: string | null;
  accepted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
  complaint?: WorkerComplaintSummary;
}

export interface WorkerAssignmentDetail extends WorkerAssignmentRow {
  complaint_images?: Array<{
    id: number;
    original_filename: string | null;
    mime_type: string;
    caption: string | null;
    download_url: string;
    created_at: string | null;
  }>;
  status_history?: Array<{
    id: number;
    previous_status: ComplaintStatusKey | null;
    new_status: ComplaintStatusKey;
    remarks: string | null;
    created_at: string | null;
  }>;
  repair_evidence?: Array<{
    id: number;
    assignment_id: number;
    mime_type: string;
    notes: string | null;
    verification_status: string;
    verification_notes: string | null;
    created_at: string | null;
    download_url: string;
  }>;
}

export interface WorkerAvailabilityData {
  id: number;
  worker_id: number;
  availability_status: "available" | "busy" | "on_leave" | "offline";
  max_active_assignments: number;
  current_active_assignments: number;
  service_zone: string | null;
  specialization: string | null;
  updated_at: string | null;
}

export async function fetchWorkerAssignments(): Promise<WorkerAssignmentRow[]> {
  const response = await apiClient.get<ApiSuccessResponse<WorkerAssignmentRow[]>>("/assignments");
  return response.data.data;
}

export async function fetchWorkerAssignmentDetail(
  assignmentId: number,
): Promise<WorkerAssignmentDetail> {
  const response = await apiClient.get<ApiSuccessResponse<WorkerAssignmentDetail>>(
    `/assignments/${assignmentId}`,
  );
  return response.data.data;
}

export async function startWorkerAssignment(assignmentId: number): Promise<WorkerAssignmentRow> {
  const response = await apiClient.post<ApiSuccessResponse<WorkerAssignmentRow>>(
    `/assignments/${assignmentId}/start`,
  );
  return response.data.data;
}

export async function submitWorkerRepairEvidence(
  assignmentId: number,
  completionDescription: string,
  files: File[],
  onUploadProgress?: (percent: number) => void,
): Promise<void> {
  const formData = new FormData();
  formData.append("completion_description", completionDescription);
  for (const file of files) {
    formData.append("evidence", file);
  }
  await apiClient.post(`/assignments/${assignmentId}/submit-work`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (evt) => {
      if (evt.total && onUploadProgress) {
        onUploadProgress(Math.round((evt.loaded * 100) / evt.total));
      }
    },
  });
}

export async function fetchWorkerAvailability(workerId: number): Promise<WorkerAvailabilityData> {
  const response = await apiClient.get<ApiSuccessResponse<WorkerAvailabilityData>>(
    `/workers/${workerId}/availability`,
  );
  return response.data.data;
}

export async function updateWorkerAvailabilityApi(
  workerId: number,
  availabilityStatus: "available" | "busy" | "on_leave" | "offline",
): Promise<WorkerAvailabilityData> {
  const response = await apiClient.patch<ApiSuccessResponse<WorkerAvailabilityData>>(
    `/workers/${workerId}/availability`,
    { availability_status: availabilityStatus },
  );
  return response.data.data;
}
