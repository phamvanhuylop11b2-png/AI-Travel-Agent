import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ServiceOption } from "@/api/serviceApi";
import { useAuth } from "@/hooks/useAuth";
import { useBookingContactForm } from "@/hooks/useBookingContactForm";
import { useManualBookingSubmit } from "@/hooks/useManualBookingSubmit";
import { useRoomAvailability } from "@/hooks/useRoomAvailability";
import {
  resolveAvailabilityPresentation,
  type AvailabilityPresentation,
} from "@/utils/availabilityStatus";
import { loadPendingBooking } from "@/utils/bookingPendingStorage";
import { addDaysIso, getTodayVietnamIso } from "@/utils/formatDate";
import {
  validateBookingSelection,
  validateHotelBookingForm,
} from "@/utils/validateBookingForm";

interface UseHotelBookingControllerParams {
  serviceId: string;
  options: ServiceOption[];
  selectedOptionId: string;
  onAvailabilityChange?: (
    optionId: string,
    presentation: AvailabilityPresentation | null
  ) => void;
}

export function useHotelBookingController({
  serviceId,
  options,
  selectedOptionId,
  onAvailabilityChange,
}: UseHotelBookingControllerParams) {
  const { user } = useAuth();
  const ownerScope = user ? `user:${user.id}` : "guest";
  const todayIso = useMemo(() => getTodayVietnamIso(), []);
  const restored = useMemo(
    () => loadPendingBooking(serviceId, ownerScope),
    [serviceId, ownerScope]
  );

  const [startDate, setStartDate] = useState<string>(
    () => restored?.startDate ?? todayIso
  );
  const [endDate, setEndDate] = useState<string>(
    () => restored?.endDate ?? addDaysIso(todayIso, 1)
  );
  const [quantityText, setQuantityText] = useState<string>(() =>
    restored ? String(restored.quantity) : "1"
  );

  const contact = useBookingContactForm();
  const selectedOption = useMemo(
    () => options.find((opt) => opt.id === selectedOptionId) ?? null,
    [options, selectedOptionId]
  );

  const selectionErrors = useMemo(
    () =>
      validateBookingSelection({
        optionId: selectedOptionId,
        startDate,
        endDate,
        quantity: quantityText,
      }),
    [selectedOptionId, startDate, endDate, quantityText]
  );

  const hasValidDates = Boolean(
    startDate && endDate && !selectionErrors.startDate && !selectionErrors.endDate
  );
  const parsedQuantity = Number(quantityText) || 1;

  const {
    result: availability,
    loading: checkingAvailability,
    error: availabilityError,
    recheck,
  } = useRoomAvailability({
    optionId: selectedOptionId,
    startDate,
    endDate,
    quantity: parsedQuantity,
    enabled: Object.keys(selectionErrors).length === 0,
  });

  const presentation = useMemo(
    () =>
      resolveAvailabilityPresentation({
        serviceType: "HOTEL",
        loading: checkingAvailability,
        hasValidDates,
        requestedQuantity: parsedQuantity,
        priceStatus: selectedOption?.priceStatus,
        availability,
      }),
    [
      checkingAvailability,
      hasValidDates,
      parsedQuantity,
      selectedOption?.priceStatus,
      availability,
    ]
  );

  useEffect(() => {
    if (!onAvailabilityChange || !selectedOptionId) return;
    onAvailabilityChange(selectedOptionId, availabilityError ? null : presentation);
  }, [onAvailabilityChange, selectedOptionId, availabilityError, presentation]);

  const contentFingerprint = useMemo(
    () =>
      [
        selectedOptionId,
        startDate,
        endDate,
        quantityText,
        contact.trimmedContact.name,
        contact.trimmedContact.phone,
        contact.trimmedContact.email,
      ].join("|"),
    [
      selectedOptionId,
      startDate,
      endDate,
      quantityText,
      contact.trimmedContact.name,
      contact.trimmedContact.phone,
      contact.trimmedContact.email,
    ]
  );

  const submit = useManualBookingSubmit({
    serviceId,
    serviceType: "HOTEL",
    contentFingerprint,
    onRefreshAvailability: recheck,
  });

  useEffect(() => {
    if (!restored) return;
    setStartDate(restored.startDate);
    if (restored.endDate) {
      setEndDate(restored.endDate);
    }
    setQuantityText(String(restored.quantity));
  }, [restored]);

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (nextStart && endDate && endDate <= nextStart) {
      setEndDate(addDaysIso(nextStart, 1));
    }
  };

  const buildPayload = (expectedTotalVnd?: number) => ({
    optionId: submit.pendingBooking?.optionId ?? selectedOptionId,
    startDate: submit.pendingBooking?.startDate ?? startDate,
    endDate: submit.pendingBooking?.endDate ?? endDate,
    quantity: submit.pendingBooking?.quantity ?? parsedQuantity,
    ...(expectedTotalVnd !== undefined ? { expectedTotalVnd } : {}),
    source: "MANUAL" as const,
    contact: contact.trimmedContact,
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submit.submitting || submit.pendingBooking) return;

    const allErrors = validateHotelBookingForm({
      optionId: selectedOptionId,
      startDate,
      endDate,
      quantity: quantityText,
      contactName: contact.contactName,
      contactPhone: contact.contactPhone,
      contactEmail: contact.contactEmail,
    });
    contact.setContactErrors({
      contactName: allErrors.contactName,
      contactPhone: allErrors.contactPhone,
      contactEmail: allErrors.contactEmail,
    });
    if (Object.keys(allErrors).length > 0) return;

    if (selectedOption?.priceStatus === "UNVERIFIED") {
      submit.setSubmitError(
        "Chưa xác minh giá – Vui lòng liên hệ khách sạn để nhận báo giá, hệ thống chặn xác nhận đặt trực tuyến."
      );
      return;
    }

    if (!availability?.available || availability.totalAmountVnd === null) {
      submit.setSubmitError(
        presentation.detailMessage ||
          presentation.label ||
          "Phòng hiện chưa thể đặt cho khoảng ngày đã chọn."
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
    todayIso,
    startDate,
    endDate,
    quantityText,
    parsedQuantity,
    selectedOption,
    selectionErrors,
    hasValidDates,
    availability,
    checkingAvailability,
    availabilityError,
    presentation,
    contact,
    submit,
    recheck,
    handleStartDateChange,
    setEndDate,
    setQuantityText,
    handleSubmit,
    handleConfirmNewPrice,
    handleRetryPending,
  };
}

