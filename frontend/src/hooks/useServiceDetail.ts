import { useCallback, useEffect, useRef, useState } from "react";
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
  refreshSilently: () => void;
}

export function useServiceDetail(id: string | undefined): UseServiceDetailResult {
  const [service, setService] = useState<ServiceDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [reloadKey, setReloadKey] = useState<number>(0);
  const requestSeqRef = useRef<number>(0);
  const silentAbortRef = useRef<AbortController | null>(null);

  const retry = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  const refreshSilently = useCallback(() => {
    if (!id) return;
    silentAbortRef.current?.abort();
    const controller = new AbortController();
    silentAbortRef.current = controller;
    const seq = ++requestSeqRef.current;

    fetchServiceById(id, controller.signal)
      .then((detail) => {
        if (seq !== requestSeqRef.current || controller.signal.aborted) return;
        setService(detail);
      })
      .catch(() => {
        // Giữ nguyên dữ liệu hiện tại nếu làm mới nền gặp lỗi mạng tạm thời
      });
  }, [id]);

  useEffect(() => {
    silentAbortRef.current?.abort();
    const seq = ++requestSeqRef.current;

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
        if (seq !== requestSeqRef.current || controller.signal.aborted) return;
        setService(detail);
      })
      .catch((err) => {
        if (
          seq !== requestSeqRef.current ||
          controller.signal.aborted ||
          isRequestCanceled(err)
        ) {
          return;
        }
        setService(null);
        if (err instanceof ApiClientError && err.statusCode === 404) {
          setNotFound(true);
          return;
        }
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (seq === requestSeqRef.current && !controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
      silentAbortRef.current?.abort();
    };
  }, [id, reloadKey]);

  return { service, loading, error, notFound, retry, refreshSilently };
}
