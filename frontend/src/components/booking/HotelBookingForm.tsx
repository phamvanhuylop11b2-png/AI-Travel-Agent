import { CalendarCheck2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import type { ServiceOption } from "@/api/serviceApi";
import { BookingContactFields } from "@/components/booking/BookingContactFields";
import { BookingSubmitFeedback } from "@/components/booking/BookingSubmitFeedback";
import { HotelBookingSummary } from "@/components/booking/HotelBookingSummary";
import { HotelStayFields } from "@/components/booking/HotelStayFields";
import { useBookingContactForm } from "@/hooks/useBookingContactForm";
import { useManualBookingSubmit } from "@/hooks/useManualBookingSubmit";
import { useRoomAvailability } from "@/hooks/useRoomAvailability";
import { loadPendingBooking } from "@/utils/bookingPendingStorage";
import { addDaysIso, getTodayVietnamIso } from "@/utils/formatDate";
import {
  validateBookingSelection,
  validateHotelBookingForm,
} from "@/utils/validateBookingForm";

interface HotelBookingFormProps {
  serviceId: string;
  hotelName: string;
  options: ServiceOption[];
  selectedOptionId: string;
  onSelectOptionId: (optionId: string) => void;
}

export function HotelBookingForm({
  serviceId,
  hotelName,
  options,
  selectedOptionId,
  onSelectOptionId,
}: HotelBookingFormProps) {
  const todayIso = useMemo(() => getTodayVietnamIso(), []);
  const restored = useMemo(() => loadPendingBooking(serviceId), [serviceId]);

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
        "Hạng phòng này chưa có giá xác minh. Vui lòng liên hệ khách sạn để nhận báo giá, hệ thống chặn xác nhận đặt trực tuyến."
      );
      return;
    }

    if (!availability?.available || availability.totalAmountVnd === null) {
      submit.setSubmitError(
        availability?.message ||
          "Phòng hiện không đủ chỗ hoặc chưa thể đặt cho khoảng ngày đã chọn."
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

  if (options.length === 0) return null;

  return (
    <section
      id="hotel-booking-section"
      className="surface-card flex flex-col gap-6 p-6"
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-primary">
          <CalendarCheck2 className="h-5 w-5" />
          <h2 className="text-xl font-bold text-foreground">
            Đặt phòng khách sạn
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Điền lịch lưu trú và thông tin liên hệ tại{" "}
          <strong className="text-foreground">{hotelName}</strong>. Tổng tiền và
          tình trạng phòng trống được tính trực tiếp từ máy chủ.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-6 lg:grid-cols-12"
        noValidate
      >
        <div className="flex flex-col gap-4 lg:col-span-7">
          <HotelStayFields
            options={options}
            selectedOptionId={selectedOptionId}
            todayIso={todayIso}
            startDate={startDate}
            endDate={endDate}
            quantityText={quantityText}
            errors={selectionErrors}
            onSelectOptionId={onSelectOptionId}
            onStartDateChange={handleStartDateChange}
            onEndDateChange={setEndDate}
            onQuantityChange={setQuantityText}
          />

          <BookingContactFields
            contactName={contact.contactName}
            contactPhone={contact.contactPhone}
            contactEmail={contact.contactEmail}
            errors={contact.contactErrors}
            onChangeName={contact.setContactName}
            onChangePhone={contact.setContactPhone}
            onChangeEmail={contact.setContactEmail}
            onBlurField={contact.handleContactBlur}
          />

          <BookingSubmitFeedback
            serviceType="HOTEL"
            submitLabel="Xác nhận đặt phòng"
            submitDisabled={
              submit.submitting ||
              checkingAvailability ||
              selectedOption?.priceStatus === "UNVERIFIED" ||
              !availability?.available ||
              Boolean(submit.priceChange) ||
              Boolean(submit.pendingBooking)
            }
            submitting={submit.submitting}
            checkingStatus={submit.checkingStatus}
            priceChange={submit.priceChange}
            pendingBooking={submit.pendingBooking}
            submitError={submit.submitError}
            lookupMessage={submit.lookupMessage}
            lookupError={submit.lookupError}
            onConfirmNewPrice={() => void handleConfirmNewPrice()}
            onDismissPriceChange={submit.dismissPriceChange}
            onCheckStatus={() => void submit.checkPendingStatus()}
            onRetryPending={() => void handleRetryPending()}
            onResetExpiredPending={submit.resetExpiredPending}
          />
        </div>

        <div className="lg:col-span-5">
          <HotelBookingSummary
            selectedOption={selectedOption}
            startDate={startDate}
            endDate={endDate}
            quantity={parsedQuantity}
            availability={availability}
            loading={checkingAvailability}
            error={availabilityError}
            onRecheck={recheck}
          />
        </div>
      </form>
    </section>
  );
}
