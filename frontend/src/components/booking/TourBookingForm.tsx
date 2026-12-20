import { Clock, Compass, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ServiceOption } from "@/api/serviceApi";
import { BookingContactFields } from "@/components/booking/BookingContactFields";
import { BookingExceptionBanner } from "@/components/booking/BookingExceptionBanner";
import { PriceChangedAlert } from "@/components/booking/PriceChangedAlert";
import { TourBookingSummary } from "@/components/booking/TourBookingSummary";
import { TourScheduleFields } from "@/components/booking/TourScheduleFields";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useManualBookingSubmit } from "@/hooks/useManualBookingSubmit";
import { useTourAvailability } from "@/hooks/useTourAvailability";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { getTodayVietnamIso } from "@/utils/formatDate";
import { validateContactFields } from "@/utils/validateBookingForm";
import {
  validateTourBookingForm,
  validateTourSelection,
  type TourBookingFieldErrors,
} from "@/utils/validateTourBooking";

interface TourBookingFormProps {
  tourName: string;
  durationDays: number | null;
  conditions: string | null;
  options: ServiceOption[];
  selectedOptionId: string;
  onSelectOptionId: (optionId: string) => void;
}

export function TourBookingForm({
  tourName,
  durationDays,
  conditions,
  options,
  selectedOptionId,
  onSelectOptionId,
}: TourBookingFormProps) {
  const todayIso = useMemo(() => getTodayVietnamIso(), []);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.id === selectedOptionId) ?? null,
    [options, selectedOptionId]
  );

  const scheduleDates = useMemo(
    () =>
      (selectedOption?.scheduleDates ?? []).filter((item) => item.date >= todayIso),
    [selectedOption, todayIso]
  );

  const allowedDates = useMemo(
    () => scheduleDates.map((item) => item.date),
    [scheduleDates]
  );

  const defaultDepartureDate = useMemo(() => {
    const firstAvailable = scheduleDates.find((d) => d.remainingQuantity > 0);
    return firstAvailable?.date ?? scheduleDates[0]?.date ?? todayIso;
  }, [scheduleDates, todayIso]);

  const [startDate, setStartDate] = useState<string>(defaultDepartureDate);
  const [quantityText, setQuantityText] = useState<string>("1");
  const [contactName, setContactName] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [contactEmail, setContactEmail] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<TourBookingFieldErrors>({});

  useEffect(() => {
    if (allowedDates.length > 0 && !allowedDates.includes(startDate)) {
      setStartDate(defaultDepartureDate);
    }
  }, [allowedDates, defaultDepartureDate, startDate]);

  const selectionErrors = useMemo(
    () =>
      validateTourSelection(
        { optionId: selectedOptionId, startDate, quantity: quantityText },
        allowedDates.length > 0 ? allowedDates : undefined
      ),
    [selectedOptionId, startDate, quantityText, allowedDates]
  );

  const isSelectionValid = Object.keys(selectionErrors).length === 0;
  const parsedQuantity = Number(quantityText) || 1;

  const {
    result: availability,
    loading: checkingAvailability,
    error: availabilityError,
    recheck,
  } = useTourAvailability({
    optionId: selectedOptionId,
    startDate,
    quantity: parsedQuantity,
    enabled: isSelectionValid,
  });

  const contentFingerprint = useMemo(
    () =>
      [
        selectedOptionId,
        startDate,
        quantityText,
        contactName.trim(),
        contactPhone.trim(),
        contactEmail.trim(),
      ].join("|"),
    [
      selectedOptionId,
      startDate,
      quantityText,
      contactName,
      contactPhone,
      contactEmail,
    ]
  );

  const {
    submitting,
    submitError,
    priceChange,
    submitBooking,
    setSubmitError,
    dismissPriceChange,
  } = useManualBookingSubmit({
    contentFingerprint,
    onRefreshAvailability: recheck,
  });

  const handleContactBlur = (
    field: "contactName" | "contactPhone" | "contactEmail"
  ) => {
    const contactErrs = validateContactFields({
      contactName,
      contactPhone,
      contactEmail,
    });
    setFieldErrors((prev) => ({ ...prev, [field]: contactErrs[field] }));
  };

  const buildPayload = (expectedTotalVnd?: number) => ({
    optionId: selectedOptionId,
    startDate,
    quantity: parsedQuantity,
    ...(expectedTotalVnd !== undefined ? { expectedTotalVnd } : {}),
    source: "MANUAL" as const,
    contact: {
      name: contactName.trim(),
      phone: contactPhone.trim(),
      email: contactEmail.trim(),
    },
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const allErrors = validateTourBookingForm(
      {
        optionId: selectedOptionId,
        startDate,
        quantity: quantityText,
        contactName,
        contactPhone,
        contactEmail,
      },
      allowedDates.length > 0 ? allowedDates : undefined
    );
    setFieldErrors(allErrors);
    if (Object.keys(allErrors).length > 0) return;

    if (!availability?.available || availability.totalAmountVnd === null) {
      setSubmitError(
        availability?.message ||
          "Ngày khởi hành đã chọn không đủ chỗ hoặc chưa mở lịch đặt."
      );
      return;
    }

    await submitBooking(buildPayload(availability.totalAmountVnd));
  };

  const handleConfirmNewPrice = async () => {
    if (!priceChange || submitting) return;
    await submitBooking(buildPayload(priceChange.currentTotalAmountVnd));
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
        </div>
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">{tourName}</strong>
          {selectedOption?.unitPriceVnd !== null &&
          selectedOption?.unitPriceVnd !== undefined
            ? ` — Đơn giá: ${formatCurrencyVnd(selectedOption.unitPriceVnd)} / người.`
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
            scheduleDates={scheduleDates}
            todayIso={todayIso}
            startDate={startDate}
            quantityText={quantityText}
            errors={selectionErrors}
            onSelectOptionId={onSelectOptionId}
            onStartDateChange={setStartDate}
            onQuantityChange={setQuantityText}
          />

          <BookingContactFields
            contactName={contactName}
            contactPhone={contactPhone}
            contactEmail={contactEmail}
            errors={fieldErrors}
            onChangeName={setContactName}
            onChangePhone={setContactPhone}
            onChangeEmail={setContactEmail}
            onBlurField={handleContactBlur}
          />

          {priceChange && (
            <PriceChangedAlert
              serviceType="TOUR"
              details={priceChange}
              submitting={submitting}
              onConfirmNewPrice={() => void handleConfirmNewPrice()}
              onDismiss={dismissPriceChange}
            />
          )}

          <BookingExceptionBanner serviceType="TOUR" error={submitError} />

          <div>
            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto"
              disabled={
                submitting ||
                checkingAvailability ||
                !availability?.available ||
                Boolean(priceChange)
              }
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <span>Xác nhận đặt tour</span>
              )}
            </Button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <TourBookingSummary
            tourName={tourName}
            durationDays={durationDays}
            selectedOption={selectedOption}
            startDate={startDate}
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
