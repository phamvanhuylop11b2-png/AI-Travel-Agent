import { useCallback, useEffect, useRef, useState } from "react";
import {
  checkServiceAvailability,
  type AvailabilityCheckResult,
} from "@/api/bookingApi";
import { getErrorMessage, isRequestCanceled } from "@/api/httpClient";
import { useVisibilityRefresh } from "@/hooks/useVisibilityRefresh";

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
  const requestSeqRef = useRef<number>(0);

  const recheck = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  const { optionId, startDate, quantity, enabled } = params;

  useVisibilityRefresh(recheck, enabled && Boolean(optionId));

  useEffect(() => {
    const seq = ++requestSeqRef.current;

    if (!enabled || !optionId || !startDate || quantity < 1) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    // Xóa kết quả của phương án/ngày cũ ngay lập tức để không hiển thị dữ liệu cũ khi đang tải
    setResult(null);
    setError(null);
    setLoading(true);

    checkServiceAvailability(
      { optionId, startDate, quantity },
      controller.signal
    )
      .then((data) => {
        if (seq !== requestSeqRef.current || controller.signal.aborted) return;
        setResult(data);
      })
      .catch((err) => {
        if (
          seq !== requestSeqRef.current ||
          controller.signal.aborted ||
          isRequestCanceled(err)
        ) {
          return;
        }
        setResult(null);
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (seq === requestSeqRef.current && !controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [optionId, startDate, quantity, enabled, reloadKey]);

  return { result, loading, error, recheck };
}
