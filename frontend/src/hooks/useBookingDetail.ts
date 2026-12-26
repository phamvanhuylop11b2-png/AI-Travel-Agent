import { useCallback, useEffect, useState } from "react";
import { fetchBookingById, type BookingDetail } from "@/api/bookingApi";
import {
  ApiClientError,
  getErrorMessage,
  isRequestCanceled,
} from "@/api/httpClient";

interface UseBookingDetailResult {
  booking: BookingDetail | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  forbidden: boolean;
  retry: () => void;
}

export function useBookingDetail(
  id: string | undefined
): UseBookingDetailResult {
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [forbidden, setForbidden] = useState<boolean>(false);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const retry = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!id) {
      setBooking(null);
      setLoading(false);
      setNotFound(true);
      setForbidden(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setNotFound(false);
    setForbidden(false);

    fetchBookingById(id, controller.signal)
      .then((data) => {
        setBooking(data);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        setBooking(null);
        if (err instanceof ApiClientError && err.statusCode === 404) {
          setNotFound(true);
          return;
        }
        if (err instanceof ApiClientError && err.statusCode === 403) {
          setForbidden(true);
          setError(getErrorMessage(err));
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

  return { booking, loading, error, notFound, forbidden, retry };
}
