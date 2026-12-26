import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ApiClientError } from "@/api/httpClient";
import type { ServiceOption } from "@/api/serviceApi";
import { useAuth } from "@/hooks/useAuth";
import { useBookingContactForm } from "@/hooks/useBookingContactForm";
import { useManualBookingSubmit } from "@/hooks/useManualBookingSubmit";
import { useTourAvailability } from "@/hooks/useTourAvailability";
import { useTourSelectionState } from "@/hooks/useTourSelectionState";
import {
  resolveAvailabilityPresentation,
  type AvailabilityPresentation,
} from "@/utils/availabilityStatus";
import { loadPendingBooking } from "@/utils/bookingPendingStorage";
import { validateTourBookingForm } from "@/utils/validateTourBooking";

interface UseTourBookingControllerParams {
  serviceId: string;
  options: ServiceOption[];
  selectedOptionId: string;
  onAvailabilityChange?: (
    optionId: string,
    presentation: AvailabilityPresentation | null
  ) => void;
}

export function useTourBookingController({
  serviceId,
  options,
  selectedOptionId,
  onAvailabilityChange,
}: UseTourBookingControllerParams) {
  const { user } = useAuth();
  const ownerScope = user ? `user:${user.id}` : "guest";
  const restored = useMemo(
    () => loadPendingBooking(serviceId, ownerScope),
    [serviceId, ownerScope]
  );
  const [liveRemainingByDate, setLiveRemainingByDate] = useState<
    Record<string, number>
  >({});

  // Khi service.options được làm mới nền từ GET /services/:id, bỏ cache cũ để dùng scheduleDates mới nhất
  useEffect(() => {
    setLiveRemainingByDate({});
  }, [options]);

  const initialSelection = useMemo(
    () =>
      restored
        ? { startDate: restored.startDate, quantity: restored.quantity }
        : undefined,
    [restored]
  );

  const selection = useTourSelectionState(
    options,
    selectedOptionId,
    liveRemainingByDate,
    initialSelection
  );
  const contact = useBookingContactForm();

  const parsedQuantity = Number(selection.quantityText);
  const hasValidDate = Boolean(
    selection.startDate && !selection.selectionErrors.startDate
  );
  const canQueryBackend =
    Boolean(selectedOptionId) &&
    hasValidDate &&
    Number.isInteger(parsedQuantity) &&
    parsedQuantity >= 1;

  const {
    result: availability,
    loading: checkingAvailability,
    error: availabilityError,
    recheck,
  } = useTourAvailability({
    optionId: selectedOptionId,
    startDate: selection.startDate,
    quantity: canQueryBackend ? parsedQuantity : 1,
    enabled: canQueryBackend,
  });

  const presentation = useMemo(
    () =>
      resolveAvailabilityPresentation({
        serviceType: "TOUR",
        loading: checkingAvailability,
        hasValidDates: hasValidDate,
        requestedQuantity:
          Number.isInteger(parsedQuantity) && parsedQuantity > 0
            ? parsedQuantity
            : 1,
        priceStatus: selection.selectedOption?.priceStatus,
        availability,
      }),
    [
      checkingAvailability,
      hasValidDate,
      parsedQuantity,
      selection.selectedOption?.priceStatus,
      availability,
    ]
  );

  useEffect(() => {
    if (!availability || !selectedOptionId || !selection.startDate) return;
    if (availability.reason === "SCHEDULE_NOT_OPEN") return;
    const key = `${selectedOptionId}:${selection.startDate}`;
    setLiveRemainingByDate((prev) =>
      prev[key] === availability.remainingQuantity
        ? prev
        : { ...prev, [key]: availability.remainingQuantity }
    );
  }, [availability, selectedOptionId, selection.startDate]);

  useEffect(() => {
    if (!onAvailabilityChange || !selectedOptionId) return;
    onAvailabilityChange(selectedOptionId, availabilityError ? null : presentation);
  }, [onAvailabilityChange, selectedOptionId, availabilityError, presentation]);

  const contentFingerprint = useMemo(
    () =>
      [
        selectedOptionId,
        selection.startDate,
        selection.quantityText,
        contact.trimmedContact.name,
        contact.trimmedContact.phone,
        contact.trimmedContact.email,
      ].join("|"),
    [
      selectedOptionId,
      selection.startDate,
      selection.quantityText,
      contact.trimmedContact.name,
      contact.trimmedContact.phone,
      contact.trimmedContact.email,
    ]
  );

  const submit = useManualBookingSubmit({
    serviceId,
    serviceType: "TOUR",
    contentFingerprint,
    onRefreshAvailability: recheck,
  });

  useEffect(() => {
    if (
      submit.submitError instanceof ApiClientError &&
      submit.submitError.code === "INSUFFICIENT_AVAILABILITY" &&
      typeof submit.submitError.details?.remainingQuantity === "number" &&
      selectedOptionId &&
      selection.startDate
    ) {
      const nextRem = submit.submitError.details.remainingQuantity;
      const key = `${selectedOptionId}:${selection.startDate}`;
      setLiveRemainingByDate((prev) =>
        prev[key] === nextRem ? prev : { ...prev, [key]: nextRem }
      );
    }
  }, [submit.submitError, selectedOptionId, selection.startDate]);

  const buildPayload = (expectedTotalVnd?: number) => ({
    optionId: submit.pendingBooking?.optionId ?? selectedOptionId,
    startDate: submit.pendingBooking?.startDate ?? selection.startDate,
    quantity: submit.pendingBooking?.quantity ?? parsedQuantity,
    ...(expectedTotalVnd !== undefined ? { expectedTotalVnd } : {}),
    source: "MANUAL" as const,
    contact: contact.trimmedContact,
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submit.submitting || submit.pendingBooking) return;

    const allErrors = validateTourBookingForm(
      {
        optionId: selectedOptionId,
        startDate: selection.startDate,
        quantity: selection.quantityText,
        contactName: contact.contactName,
        contactPhone: contact.contactPhone,
        contactEmail: contact.contactEmail,
      },
      selection.allowedDates.length > 0 ? selection.allowedDates : undefined,
      selection.guestPolicy
    );
    contact.setContactErrors({
      contactName: allErrors.contactName,
      contactPhone: allErrors.contactPhone,
      contactEmail: allErrors.contactEmail,
    });
    if (Object.keys(allErrors).length > 0) return;

    if (!availability?.available || availability.totalAmountVnd === null) {
      submit.setSubmitError(
        presentation.detailMessage ||
          presentation.label ||
          "Ngày khởi hành hoặc số lượng khách chưa đủ điều kiện đặt trực tuyến."
      );
      return;
    }

    await submit.submitBooking(buildPayload(availability.totalAmountVnd));
  };

  const handleConfirmNewPrice = async () => {
    if (!submit.priceChange || submit.submitting) return;
    await submit.submitBooking(
      buildPayload(submit.priceChange.currentTotalAmountVnd),
      { isConfirmingNewPrice: true }
    );
  };

  const handleRetryPending = async () => {
    await submit.retryPendingSubmit((confirmedTotal) => {
      const contactErrs = contact.validateContactNow();
      if (Object.keys(contactErrs).length > 0) {
        submit.setSubmitError(
          "Vui lòng nhập lại họ tên, số điện thoại và email trước khi bấm Thử lại (hoặc bấm Kiểm tra trạng thái đơn ngay)."
        );
        return null;
      }
      return buildPayload(confirmedTotal);
    });
  };

  return {
    selection,
    contact,
    parsedQuantity,
    hasValidDate,
    availability,
    checkingAvailability,
    availabilityError,
    presentation,
    submit,
    recheck,
    handleSubmit,
    handleConfirmNewPrice,
    handleRetryPending,
  };
}

