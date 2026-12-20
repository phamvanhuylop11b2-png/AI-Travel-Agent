import { useCallback, useEffect, useState } from "react";
import {
  checkHotelAvailability,
  type AvailabilityCheckResult,
} from "@/api/bookingApi";
import { getErrorMessage, isRequestCanceled } from "@/api/httpClient";

interface UseRoomAvailabilityParams {
  optionId: string;
  startDate: string;
  endDate: string;
  quantity: number;
  enabled: boolean;
}

interface UseRoomAvailabilityResult {
  result: AvailabilityCheckResult | null;
  loading: boolean;
  error: string | null;
  recheck: () => void;
}

export function useRoomAvailability(
  params: UseRoomAvailabilityParams
): UseRoomAvailabilityResult {
  const [result, setResult] = useState<AvailabilityCheckResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const recheck = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  const { optionId, startDate, endDate, quantity, enabled } = params;

  useEffect(() => {
    if (!enabled || !optionId || !startDate || !endDate || quantity < 1) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    checkHotelAvailability(
      { optionId, startDate, endDate, quantity },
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
  }, [optionId, startDate, endDate, quantity, enabled, reloadKey]);

  return { result, loading, error, recheck };
}

