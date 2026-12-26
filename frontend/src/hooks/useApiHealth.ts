import { useCallback, useEffect, useState } from "react";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchAnalyticsSummary, fetchApiHealth } from "@/services/healthService";
import type { AnalyticsSummary, HealthData } from "@/types/api";

interface ApiHealthState {
  health: HealthData | null;
  analytics: AnalyticsSummary | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useApiHealth(): ApiHealthState {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [healthData, analyticsData] = await Promise.all([
        fetchApiHealth(),
        fetchAnalyticsSummary(),
      ]);
      setHealth(healthData);
      setAnalytics(analyticsData);
    } catch (err) {
      setHealth(null);
      setAnalytics(null);
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { health, analytics, isLoading, error, refresh };
}
