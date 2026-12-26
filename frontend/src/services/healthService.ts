import { apiClient } from "@/services/apiClient";
import type { AnalyticsSummary, ApiSuccessResponse, HealthData } from "@/types/api";

export async function fetchApiHealth(): Promise<HealthData> {
  const response = await apiClient.get<ApiSuccessResponse<HealthData>>("/health");
  return response.data.data;
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  const response = await apiClient.get<ApiSuccessResponse<AnalyticsSummary>>("/analytics/summary");
  return response.data.data;
}
