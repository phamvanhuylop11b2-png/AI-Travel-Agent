import { useCallback, useEffect, useState } from "react";
import {
  checkServiceAvailability,
  type AvailabilityCheckResult,
} from "@/api/bookingApi";
import { getErrorMessage, isRequestCanceled } from "@/api/httpClient";

interface UseTourAvailabilityParams {
  optionId: string;
  startDate: string;
  quantity: number;
  enabled: boolean;
}

interface UseTourAvailabilityResult {
  result: AvailabilityCheckResult | null;
  loading: boolean;
  error: string | null;
  recheck: () => void;
}

export function useTourAvailability(
  params: UseTourAvailabilityParams
): UseTourAvailabilityResult {
  const [result, setResult] = useState<AvailabilityCheckResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const recheck = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  const { optionId, startDate, quantity, enabled } = params;

  useEffect(() => {
    if (!enabled || !optionId || !startDate || quantity < 1) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    checkServiceAvailability(
      { optionId, startDate, quantity },
      controller.signal
    )
      .then((data) => {
        setResult(data);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        setResult(null);
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [optionId, startDate, quantity, enabled, reloadKey]);

  return { result, loading, error, recheck };
}

