import { Clock, Compass } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ServiceOption } from "@/api/serviceApi";
import { BookingContactFields } from "@/components/booking/BookingContactFields";
import { BookingSubmitFeedback } from "@/components/booking/BookingSubmitFeedback";
import { TourBookingSummary } from "@/components/booking/TourBookingSummary";
import { TourScheduleFields } from "@/components/booking/TourScheduleFields";
import { Badge } from "@/components/ui/Badge";
import { useBookingContactForm } from "@/hooks/useBookingContactForm";
import { useManualBookingSubmit } from "@/hooks/useManualBookingSubmit";
import { useTourAvailability } from "@/hooks/useTourAvailability";
import { useTourSelectionState } from "@/hooks/useTourSelectionState";
import { loadPendingBooking } from "@/utils/bookingPendingStorage";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { validateTourBookingForm } from "@/utils/validateTourBooking";

interface TourBookingFormProps {
  serviceId: string;
  tourName: string;
  durationDays: number | null;
  conditions: string | null;
  options: ServiceOption[];
  selectedOptionId: string;
  onSelectOptionId: (optionId: string) => void;
}

export function TourBookingForm({
  serviceId,
  tourName,
  durationDays,
  conditions,
  options,
  selectedOptionId,
  onSelectOptionId,
}: TourBookingFormProps) {
  const restored = useMemo(() => loadPendingBooking(serviceId), [serviceId]);
  const [liveRemainingByDate, setLiveRemainingByDate] = useState<
    Record<string, number>
  >({});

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
  const canQueryBackend =
    Boolean(selectedOptionId) &&
    !selection.selectionErrors.startDate &&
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

  // Đồng bộ số chỗ mới nhất từ recheck() sang dropdown ngày khởi hành và khung chọn số khách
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
        availability?.message ||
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

  if (options.length === 0) return null;

  return (
    <section
      id="tour-booking-section"
      className="surface-card flex flex-col gap-6 p-6"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-primary">
          <Compass className="h-5 w-5" />
          <h2 className="text-xl font-bold text-foreground">Đặt tour du lịch</h2>
          {durationDays && (
            <Badge variant="outline">
              <Clock className="h-3.5 w-3.5" />
              <span>{durationDays} ngày</span>
            </Badge>
          )}
          {selection.selectedOption?.priceStatus === "REFERENCE" && (
            <Badge variant="secondary">Giá tham khảo</Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">{tourName}</strong>
          {selection.selectedOption?.unitPriceVnd !== null &&
          selection.selectedOption?.unitPriceVnd !== undefined
            ? ` — Đơn giá tham khảo: ${formatCurrencyVnd(selection.selectedOption.unitPriceVnd)} / người lớn.`
            : "."}{" "}
          {conditions ?? ""}
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-6 lg:grid-cols-12"
        noValidate
      >
        <div className="flex flex-col gap-4 lg:col-span-7">
          <TourScheduleFields
            options={options}
            selectedOptionId={selectedOptionId}
            scheduleDates={selection.scheduleDates}
            todayIso={selection.todayIso}
            startDate={selection.startDate}
            quantityText={selection.quantityText}
            minGuests={selection.minGuests}
            maxGuests={selection.maxGuests}
            remainingForSelectedDate={
              availability?.remainingQuantity ??
              selection.selectedSchedule?.remainingQuantity ??
              null
            }
            bookingRules={selection.bookingRules}
            errors={selection.selectionErrors}
            onSelectOptionId={onSelectOptionId}
            onStartDateChange={selection.setStartDate}
            onQuantityChange={selection.setQuantityText}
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
            serviceType="TOUR"
            submitLabel="Xác nhận đặt tour"
            submitDisabled={
              submit.submitting ||
              checkingAvailability ||
              !availability?.available ||
              Boolean(submit.priceChange) ||
              Boolean(submit.pendingBooking) ||
              Object.keys(selection.selectionErrors).length > 0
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
          <TourBookingSummary
            tourName={tourName}
            durationDays={durationDays}
            selectedOption={selection.selectedOption}
            startDate={selection.startDate}
            quantity={
              Number.isInteger(parsedQuantity) && parsedQuantity > 0
                ? parsedQuantity
                : 1
            }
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
