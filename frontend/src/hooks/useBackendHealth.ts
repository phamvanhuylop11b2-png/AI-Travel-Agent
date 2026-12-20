import { useCallback, useEffect, useState } from "react";
import { fetchBackendHealth, type HealthData } from "@/api/healthApi";

interface UseBackendHealthState {
  health: HealthData | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useBackendHealth(): UseBackendHealthState {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBackendHealth();
      setHealth(data);
    } catch {
      setHealth(null);
      setError("Chưa kết nối được Backend (kiểm tra server cổng 5000).");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { health, loading, error, refresh };
}

