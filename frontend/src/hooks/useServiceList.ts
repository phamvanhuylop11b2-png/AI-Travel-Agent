import { useCallback, useEffect, useState } from "react";
import { getErrorMessage, isRequestCanceled } from "@/api/httpClient";
import {
  fetchServices,
  type PaginationMeta,
  type ServiceListParams,
  type ServiceSummary,
} from "@/api/serviceApi";

interface UseServiceListResult {
  items: ServiceSummary[];
  meta: PaginationMeta;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

const DEFAULT_META: PaginationMeta = {
  page: 1,
  limit: 8,
  total: 0,
  totalPages: 0,
};

export function useServiceList(params: ServiceListParams): UseServiceListResult {
  const [items, setItems] = useState<ServiceSummary[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(DEFAULT_META);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const retry = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  const { keyword, type, area, minPriceVnd, maxPriceVnd, page, limit } = params;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchServices(
      { keyword, type, area, minPriceVnd, maxPriceVnd, page, limit },
      controller.signal
    )
      .then((res) => {
        setItems(res.data);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        setItems([]);
        setMeta(DEFAULT_META);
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
  }, [keyword, type, area, minPriceVnd, maxPriceVnd, page, limit, reloadKey]);

  return { items, meta, loading, error, retry };
}

