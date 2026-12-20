import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createManualBooking,
  type CreateManualBookingPayload,
  type PriceChangedDetails,
} from "@/api/bookingApi";
import { ApiClientError } from "@/api/httpClient";
import {
  extractPriceChangedDetails,
  generateIdempotencyKey,
} from "@/utils/bookingKey";

interface UseManualBookingSubmitParams {
  contentFingerprint: string;
  onRefreshAvailability: () => void;
}

export function useManualBookingSubmit({
  contentFingerprint,
  onRefreshAvailability,
}: UseManualBookingSubmitParams) {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [priceChange, setPriceChange] = useState<PriceChangedDetails | null>(
    null
  );

  const submittingRef = useRef<boolean>(false);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const prevFingerprintRef = useRef<string>(contentFingerprint);

  // Chỉ sinh Idempotency-Key mới khi khách chủ động thay đổi nội dung đơn
  useEffect(() => {
    if (prevFingerprintRef.current !== contentFingerprint) {
      prevFingerprintRef.current = contentFingerprint;
      idempotencyKeyRef.current = generateIdempotencyKey();
      setPriceChange(null);
      setSubmitError(null);
    }
  }, [contentFingerprint]);

  const submitBooking = useCallback(
    async (payload: CreateManualBookingPayload) => {
      // Khóa đồng bộ ngay lập tức để chặn bấm đúp trong cùng khung hình
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);

      try {
        const booking = await createManualBooking(
          payload,
          idempotencyKeyRef.current
        );
        setPriceChange(null);
        navigate(`/bookings/${booking.id}`);
      } catch (err) {
        const changed = extractPriceChangedDetails(err);
        if (changed) {
          // Giá đổi -> đơn chưa ghi; chuẩn bị key mới cho lượt khách xác nhận giá mới
          idempotencyKeyRef.current = generateIdempotencyKey();
          setPriceChange(changed);
          onRefreshAvailability();
          return;
        }

        if (
          err instanceof ApiClientError &&
          (err.code === "IDEMPOTENCY_KEY_REUSED" ||
            err.code === "IDEMPOTENCY_KEY_EXPIRED")
        ) {
          idempotencyKeyRef.current = generateIdempotencyKey();
        }

        // Lỗi mạng/timeout giữ NGUYÊN idempotencyKeyRef để thử lại không bị trùng đơn
        setPriceChange(null);
        setSubmitError(err);
        if (
          !(
            err instanceof ApiClientError &&
            (err.code === "NETWORK_ERROR" || err.code === "REQUEST_TIMEOUT")
          )
        ) {
          onRefreshAvailability();
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [navigate, onRefreshAvailability]
  );

  const clearFeedback = useCallback(() => {
    setSubmitError(null);
    setPriceChange(null);
  }, []);

  const dismissPriceChange = useCallback(() => {
    setPriceChange(null);
  }, []);

  return {
    submitting,
    submitError,
    priceChange,
    submitBooking,
    setSubmitError,
    clearFeedback,
    dismissPriceChange,
  };
}
