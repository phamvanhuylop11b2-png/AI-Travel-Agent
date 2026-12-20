import { useCallback, useEffect, useState } from "react";
import {
  ApiClientError,
  getErrorMessage,
  isRequestCanceled,
} from "@/api/httpClient";
import { fetchServiceById, type ServiceDetail } from "@/api/serviceApi";

interface UseServiceDetailResult {
  service: ServiceDetail | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  retry: () => void;
}

export function useServiceDetail(id: string | undefined): UseServiceDetailResult {
  const [service, setService] = useState<ServiceDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const retry = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setNotFound(true);
      setService(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setNotFound(false);

    fetchServiceById(id, controller.signal)
      .then((detail) => {
        setService(detail);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        setService(null);
        if (err instanceof ApiClientError && err.statusCode === 404) {
          setNotFound(true);
          return;
        }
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
  }, [id, reloadKey]);

  return { service, loading, error, notFound, retry };
}

