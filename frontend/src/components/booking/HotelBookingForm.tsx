import { CalendarCheck2 } from "lucide-react";
import type { ServiceOption } from "@/api/serviceApi";
import { BookingContactFields } from "@/components/booking/BookingContactFields";
import { BookingSubmitFeedback } from "@/components/booking/BookingSubmitFeedback";
import { HotelBookingSummary } from "@/components/booking/HotelBookingSummary";
import { HotelStayFields } from "@/components/booking/HotelStayFields";
import { useHotelBookingController } from "@/hooks/useHotelBookingController";
import type { AvailabilityPresentation } from "@/utils/availabilityStatus";

interface HotelBookingFormProps {
  serviceId: string;
  hotelName: string;
  options: ServiceOption[];
  selectedOptionId: string;
  onSelectOptionId: (optionId: string) => void;
  onAvailabilityChange?: (
    optionId: string,
    presentation: AvailabilityPresentation | null
  ) => void;
}

export function HotelBookingForm({
  serviceId,
  hotelName,
  options,
  selectedOptionId,
  onSelectOptionId,
  onAvailabilityChange,
}: HotelBookingFormProps) {
  const ctrl = useHotelBookingController({
    serviceId,
    options,
    selectedOptionId,
    onAvailabilityChange,
  });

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
        onSubmit={(e) => void ctrl.handleSubmit(e)}
        className="grid gap-6 lg:grid-cols-12"
        noValidate
      >
        <div className="flex flex-col gap-4 lg:col-span-7">
          <HotelStayFields
            options={options}
            selectedOptionId={selectedOptionId}
            todayIso={ctrl.todayIso}
            startDate={ctrl.startDate}
            endDate={ctrl.endDate}
            quantityText={ctrl.quantityText}
            errors={ctrl.selectionErrors}
            onSelectOptionId={onSelectOptionId}
            onStartDateChange={ctrl.handleStartDateChange}
            onEndDateChange={ctrl.setEndDate}
            onQuantityChange={ctrl.setQuantityText}
          />

          <BookingContactFields
            contactName={ctrl.contact.contactName}
            contactPhone={ctrl.contact.contactPhone}
            contactEmail={ctrl.contact.contactEmail}
            errors={ctrl.contact.contactErrors}
            onChangeName={ctrl.contact.setContactName}
            onChangePhone={ctrl.contact.setContactPhone}
            onChangeEmail={ctrl.contact.setContactEmail}
            onBlurField={ctrl.contact.handleContactBlur}
          />

          <BookingSubmitFeedback
            serviceType="HOTEL"
            submitLabel="Xác nhận đặt phòng"
            submitDisabled={
              ctrl.submit.submitting ||
              ctrl.checkingAvailability ||
              ctrl.selectedOption?.priceStatus === "UNVERIFIED" ||
              !ctrl.availability?.available ||
              Boolean(ctrl.submit.priceChange) ||
              Boolean(ctrl.submit.pendingBooking)
            }
            submitting={ctrl.submit.submitting}
            checkingStatus={ctrl.submit.checkingStatus}
            priceChange={ctrl.submit.priceChange}
            pendingBooking={ctrl.submit.pendingBooking}
            submitError={ctrl.submit.submitError}
            lookupMessage={ctrl.submit.lookupMessage}
            lookupError={ctrl.submit.lookupError}
            onConfirmNewPrice={() => void ctrl.handleConfirmNewPrice()}
            onDismissPriceChange={ctrl.submit.dismissPriceChange}
            onCheckStatus={() => void ctrl.submit.checkPendingStatus()}
            onRetryPending={() => void ctrl.handleRetryPending()}
            onResetExpiredPending={ctrl.submit.resetExpiredPending}
          />
        </div>

        <div className="lg:col-span-5">
          <HotelBookingSummary
            selectedOption={ctrl.selectedOption}
            startDate={ctrl.startDate}
            endDate={ctrl.endDate}
            quantity={ctrl.parsedQuantity}
            hasValidDates={ctrl.hasValidDates}
            availability={ctrl.availability}
            presentation={ctrl.presentation}
            loading={ctrl.checkingAvailability}
            error={ctrl.availabilityError}
            onRecheck={ctrl.recheck}
          />
        </div>
      </form>
    </section>
  );
}
