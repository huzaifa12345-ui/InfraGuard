import { apiClient } from "@/services/apiClient";
import type { ApiSuccessResponse } from "@/types/api";
import type { ComplaintStatusKey } from "@/components/ui/Badge";

export interface PublicImpactStats {
  total_reports: number;
  resolved_issues: number;
  ongoing_work: number;
  registered_workers: number;
}

export interface PublicTimelineEntry {
  status: ComplaintStatusKey;
  previous_status: ComplaintStatusKey | null;
  remarks: string | null;
  created_at: string | null;
}

export interface PublicTrackedComplaint {
  complaint_code: string;
  category: string;
  severity: string;
  status: ComplaintStatusKey;
  ward_or_zone: string | null;
  created_at: string | null;
  updated_at: string | null;
  resolved_at: string | null;
  timeline: PublicTimelineEntry[];
}

export interface ContactInquiryPayload {
  full_name: string;
  email: string;
  subject: string;
  message: string;
}

export interface ContactInquiryResponse {
  reference_id: string;
  received: boolean;
}

export async function fetchPublicImpactStats(): Promise<PublicImpactStats> {
  const response = await apiClient.get<ApiSuccessResponse<PublicImpactStats>>(
    "/analytics/public-stats",
  );
  return response.data.data;
}

export async function trackPublicComplaint(
  complaintCode: string,
): Promise<PublicTrackedComplaint> {
  const cleanCode = encodeURIComponent(complaintCode.trim().toUpperCase());
  const response = await apiClient.get<ApiSuccessResponse<PublicTrackedComplaint>>(
    `/complaints/track/${cleanCode}`,
  );
  return response.data.data;
}

export async function submitContactInquiry(
  payload: ContactInquiryPayload,
): Promise<ContactInquiryResponse> {
  const response = await apiClient.post<ApiSuccessResponse<ContactInquiryResponse>>(
    "/contact",
    payload,
  );
  return response.data.data;
}
