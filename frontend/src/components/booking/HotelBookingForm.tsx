import { CalendarCheck2, Loader2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import type { ServiceOption } from "@/api/serviceApi";
import { BookingContactFields } from "@/components/booking/BookingContactFields";
import { BookingExceptionBanner } from "@/components/booking/BookingExceptionBanner";
import { HotelBookingSummary } from "@/components/booking/HotelBookingSummary";
import { HotelStayFields } from "@/components/booking/HotelStayFields";
import { PriceChangedAlert } from "@/components/booking/PriceChangedAlert";
import { Button } from "@/components/ui/Button";
import { useManualBookingSubmit } from "@/hooks/useManualBookingSubmit";
import { useRoomAvailability } from "@/hooks/useRoomAvailability";
import { addDaysIso, getTodayVietnamIso } from "@/utils/formatDate";
import {
  validateBookingSelection,
  validateContactFields,
  validateHotelBookingForm,
  type HotelBookingFieldErrors,
} from "@/utils/validateBookingForm";

interface HotelBookingFormProps {
  hotelName: string;
  options: ServiceOption[];
  selectedOptionId: string;
  onSelectOptionId: (optionId: string) => void;
}

export function HotelBookingForm({
  hotelName,
  options,
  selectedOptionId,
  onSelectOptionId,
}: HotelBookingFormProps) {
  const todayIso = useMemo(() => getTodayVietnamIso(), []);
  const [startDate, setStartDate] = useState<string>(todayIso);
  const [endDate, setEndDate] = useState<string>(() => addDaysIso(todayIso, 1));
  const [quantityText, setQuantityText] = useState<string>("1");
  const [contactName, setContactName] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [contactEmail, setContactEmail] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<HotelBookingFieldErrors>({});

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

  const isSelectionValid = Object.keys(selectionErrors).length === 0;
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
    enabled: isSelectionValid,
  });

  const contentFingerprint = useMemo(
    () =>
      [
        selectedOptionId,
        startDate,
        endDate,
        quantityText,
        contactName.trim(),
        contactPhone.trim(),
        contactEmail.trim(),
      ].join("|"),
    [
      selectedOptionId,
      startDate,
      endDate,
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

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (nextStart && endDate && endDate <= nextStart) {
      setEndDate(addDaysIso(nextStart, 1));
    }
  };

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
    endDate,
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

    const allErrors = validateHotelBookingForm({
      optionId: selectedOptionId,
      startDate,
      endDate,
      quantity: quantityText,
      contactName,
      contactPhone,
      contactEmail,
    });
    setFieldErrors(allErrors);
    if (Object.keys(allErrors).length > 0) return;

    if (selectedOption?.priceStatus === "UNVERIFIED") {
      setSubmitError(
        "Hạng phòng này chưa có giá xác minh. Vui lòng liên hệ khách sạn để nhận báo giá, hệ thống chặn xác nhận đặt trực tuyến."
      );
      return;
    }

    if (!availability?.available || availability.totalAmountVnd === null) {
      setSubmitError(
        availability?.message ||
          "Phòng hiện không đủ chỗ hoặc chưa thể đặt cho khoảng ngày đã chọn."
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
              serviceType="HOTEL"
              details={priceChange}
              submitting={submitting}
              onConfirmNewPrice={() => void handleConfirmNewPrice()}
              onDismiss={dismissPriceChange}
            />
          )}

          <BookingExceptionBanner serviceType="HOTEL" error={submitError} />

          <div>
            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto"
              disabled={
                submitting ||
                checkingAvailability ||
                selectedOption?.priceStatus === "UNVERIFIED" ||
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
                <span>Xác nhận đặt phòng</span>
              )}
            </Button>
          </div>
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
