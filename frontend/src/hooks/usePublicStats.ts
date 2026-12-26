import { useCallback, useEffect, useState } from "react";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchPublicImpactStats, type PublicImpactStats } from "@/services/publicService";

export function usePublicStats() {
  const [stats, setStats] = useState<PublicImpactStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchPublicImpactStats();
      setStats(data);
    } catch (err) {
      setStats(null);
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { stats, isLoading, error, refresh };
}
