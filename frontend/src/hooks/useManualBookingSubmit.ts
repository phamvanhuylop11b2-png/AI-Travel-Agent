import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createManualBooking,
  lookupBookingByKey,
  type CreateManualBookingPayload,
  type PriceChangedDetails,
} from "@/api/bookingApi";
import { ApiClientError, getErrorMessage } from "@/api/httpClient";
import type { ServiceType } from "@/api/serviceApi";
import { useAuth } from "@/hooks/useAuth";
import {
  extractPriceChangedDetails,
  generateIdempotencyKey,
} from "@/utils/bookingKey";
import {
  clearPendingBooking,
  getOrCreateBookingSessionId,
  isPendingKeyExpired,
  loadPendingBooking,
  savePendingBooking,
  type PendingBookingRecord,
} from "@/utils/bookingPendingStorage";

interface UseManualBookingSubmitParams {
  serviceId: string;
  serviceType: ServiceType;
  contentFingerprint: string;
  onRefreshAvailability: () => void;
}

function isNetworkOrTimeoutError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.code === "NETWORK_ERROR" || error.code === "REQUEST_TIMEOUT")
  );
}

export function useManualBookingSubmit({
  serviceId,
  serviceType,
  contentFingerprint,
  onRefreshAvailability,
}: UseManualBookingSubmitParams) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const ownerScope = user ? `user:${user.id}` : "guest";

  const [pendingBooking, setPendingBooking] =
    useState<PendingBookingRecord | null>(() =>
      loadPendingBooking(serviceId, ownerScope)
    );
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [checkingStatus, setCheckingStatus] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [lookupMessage, setLookupMessage] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [priceChange, setPriceChange] = useState<PriceChangedDetails | null>(
    null
  );

  const submittingRef = useRef<boolean>(false);
  const idempotencyKeyRef = useRef<string>(
    pendingBooking?.requestKey ?? generateIdempotencyKey()
  );
  const lastSubmittedPayloadRef = useRef<CreateManualBookingPayload | null>(
    null
  );
  const prevFingerprintRef = useRef<string>(contentFingerprint);

  // Đồng bộ lại theo dịch vụ và phạm vi chủ sở hữu (không nhận nhầm yêu cầu chờ của khách/tài khoản khác)
  useEffect(() => {
    const restored = loadPendingBooking(serviceId, ownerScope);
    setPendingBooking(restored);
    idempotencyKeyRef.current = restored?.requestKey ?? generateIdempotencyKey();
    lastSubmittedPayloadRef.current = null;
    setPriceChange(null);
    setSubmitError(null);
    setLookupMessage(null);
    setLookupError(null);
  }, [serviceId, ownerScope]);

  useEffect(() => {
    if (prevFingerprintRef.current !== contentFingerprint) {
      prevFingerprintRef.current = contentFingerprint;
      if (!pendingBooking) {
        idempotencyKeyRef.current = generateIdempotencyKey();
        lastSubmittedPayloadRef.current = null;
        setPriceChange(null);
        setSubmitError(null);
      }
    }
  }, [contentFingerprint, pendingBooking]);

  const submitBooking = useCallback(
    async (
      payload: CreateManualBookingPayload,
      options?: { isConfirmingNewPrice?: boolean }
    ) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      setLookupMessage(null);
      setLookupError(null);

      const effectivePayload: CreateManualBookingPayload = {
        ...payload,
        expectedTotalVnd:
          payload.expectedTotalVnd ?? pendingBooking?.expectedTotalVnd,
      };
      lastSubmittedPayloadRef.current = effectivePayload;

      getOrCreateBookingSessionId();
      const requestKey = pendingBooking?.requestKey ?? idempotencyKeyRef.current;
      idempotencyKeyRef.current = requestKey;

      const nextPending: PendingBookingRecord = {
        serviceId,
        serviceType,
        requestKey,
        optionId: effectivePayload.optionId,
        startDate: effectivePayload.startDate,
        endDate: effectivePayload.endDate ?? null,
        quantity: effectivePayload.quantity,
        expectedTotalVnd: effectivePayload.expectedTotalVnd ?? 0,
        submittedAt: pendingBooking?.submittedAt ?? new Date().toISOString(),
        status: "PENDING_NETWORK",
        ownerScope,
      };
      savePendingBooking(nextPending);

      try {
        const booking = await createManualBooking(effectivePayload, requestKey);
        clearPendingBooking(serviceId);
        setPendingBooking(null);
        setPriceChange(null);
        lastSubmittedPayloadRef.current = null;
        navigate(`/bookings/${booking.id}`);
      } catch (err) {
        const changed = extractPriceChangedDetails(err);
        if (changed) {
          clearPendingBooking(serviceId);
          setPendingBooking(null);
          lastSubmittedPayloadRef.current = null;
          idempotencyKeyRef.current = generateIdempotencyKey();
          setPriceChange(changed);
          onRefreshAvailability();
          return;
        }

        if (isNetworkOrTimeoutError(err)) {
          const updatedPending: PendingBookingRecord = {
            ...nextPending,
            status: isPendingKeyExpired(nextPending.submittedAt)
              ? "EXPIRED"
              : "PENDING_NETWORK",
          };
          savePendingBooking(updatedPending);
          setPendingBooking(updatedPending);
          setSubmitError(err);
          return;
        }

        if (err instanceof ApiClientError && err.code === "IDEMPOTENCY_KEY_EXPIRED") {
          const expiredPending: PendingBookingRecord = {
            ...nextPending,
            status: "EXPIRED",
          };
          savePendingBooking(expiredPending);
          setPendingBooking(expiredPending);
          setSubmitError(err);
          return;
        }

        clearPendingBooking(serviceId);
        setPendingBooking(null);
        lastSubmittedPayloadRef.current = null;
        if (!options?.isConfirmingNewPrice) {
          setPriceChange(null);
        }
        if (err instanceof ApiClientError && err.code === "IDEMPOTENCY_KEY_REUSED") {
          idempotencyKeyRef.current = generateIdempotencyKey();
        }
        setSubmitError(err);
        onRefreshAvailability();
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [navigate, onRefreshAvailability, ownerScope, pendingBooking, serviceId, serviceType]
  );

  const checkPendingStatus = useCallback(async () => {
    if (!pendingBooking || checkingStatus || submittingRef.current) return;
    setCheckingStatus(true);
    setLookupMessage(null);
    setLookupError(null);

    try {
      const result = await lookupBookingByKey({
        requestKey: pendingBooking.requestKey,
        optionId: pendingBooking.optionId,
        startDate: pendingBooking.startDate,
        endDate: pendingBooking.endDate,
        quantity: pendingBooking.quantity,
        submittedAt: pendingBooking.submittedAt,
      });

      if (result.lookupStatus === "FOUND" && result.booking) {
        clearPendingBooking(serviceId);
        setPendingBooking(null);
        setPriceChange(null);
        lastSubmittedPayloadRef.current = null;
        navigate(`/bookings/${result.booking.id}`);
        return;
      }

      const nextStatus =
        result.lookupStatus === "EXPIRED" ? "EXPIRED" : "NOT_FOUND_YET";
      const updated: PendingBookingRecord = {
        ...pendingBooking,
        status: nextStatus,
      };
      savePendingBooking(updated);
      setPendingBooking(updated);
      setLookupMessage(result.message);
    } catch (err) {
      setLookupError(getErrorMessage(err));
    } finally {
      setCheckingStatus(false);
    }
  }, [checkingStatus, navigate, pendingBooking, serviceId]);

  const retryPendingSubmit = useCallback(
    async (
      buildFallbackPayload: (
        expectedTotalVnd: number
      ) => CreateManualBookingPayload | null
    ) => {
      if (submittingRef.current || !pendingBooking) return;
      if (pendingBooking.status === "EXPIRED") return;

      const payloadToSend =
        lastSubmittedPayloadRef.current ??
        buildFallbackPayload(pendingBooking.expectedTotalVnd);

      if (!payloadToSend) return;

      await submitBooking(
        {
          ...payloadToSend,
          expectedTotalVnd: pendingBooking.expectedTotalVnd,
        },
        { isConfirmingNewPrice: Boolean(priceChange) }
      );
    },
    [pendingBooking, priceChange, submitBooking]
  );

  const resetExpiredPending = useCallback(() => {
    clearPendingBooking(serviceId);
    setPendingBooking(null);
    lastSubmittedPayloadRef.current = null;
    idempotencyKeyRef.current = generateIdempotencyKey();
    setPriceChange(null);
    setSubmitError(null);
    setLookupMessage(null);
    setLookupError(null);
    onRefreshAvailability();
  }, [onRefreshAvailability, serviceId]);

  const dismissPriceChange = useCallback(() => {
    if (pendingBooking) return;
    setPriceChange(null);
  }, [pendingBooking]);

  return {
    pendingBooking,
    submitting,
    checkingStatus,
    submitError,
    lookupMessage,
    lookupError,
    priceChange,
    submitBooking,
    checkPendingStatus,
    retryPendingSubmit,
    resetExpiredPending,
    setSubmitError,
    dismissPriceChange,
  };
}
