import { Clock, Compass } from "lucide-react";
import type { ServiceOption } from "@/api/serviceApi";
import { BookingContactFields } from "@/components/booking/BookingContactFields";
import { BookingSubmitFeedback } from "@/components/booking/BookingSubmitFeedback";
import { TourBookingSummary } from "@/components/booking/TourBookingSummary";
import { TourScheduleFields } from "@/components/booking/TourScheduleFields";
import { Badge } from "@/components/ui/Badge";
import { useTourBookingController } from "@/hooks/useTourBookingController";
import type { AvailabilityPresentation } from "@/utils/availabilityStatus";
import { formatCurrencyVnd } from "@/utils/formatCurrency";

interface TourBookingFormProps {
  serviceId: string;
  tourName: string;
  durationDays: number | null;
  conditions: string | null;
  options: ServiceOption[];
  selectedOptionId: string;
  onSelectOptionId: (optionId: string) => void;
  onAvailabilityChange?: (
    optionId: string,
    presentation: AvailabilityPresentation | null
  ) => void;
}

export function TourBookingForm({
  serviceId,
  tourName,
  durationDays,
  conditions,
  options,
  selectedOptionId,
  onSelectOptionId,
  onAvailabilityChange,
}: TourBookingFormProps) {
  const ctrl = useTourBookingController({
    serviceId,
    options,
    selectedOptionId,
    onAvailabilityChange,
  });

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
          {ctrl.selection.selectedOption?.priceStatus === "REFERENCE" && (
            <Badge variant="secondary">Giá tham khảo</Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Chọn suất tour, ngày khởi hành, số lượng khách và nhập thông tin liên
          hệ để hoàn tất đặt tour{" "}
          <strong className="text-foreground">{tourName}</strong>
          {ctrl.selection.selectedOption?.unitPriceVnd !== null &&
          ctrl.selection.selectedOption?.unitPriceVnd !== undefined
            ? ` (đơn giá tham khảo ${formatCurrencyVnd(ctrl.selection.selectedOption.unitPriceVnd)} / người lớn).`
            : "."}{" "}
          {conditions ?? ""}
        </p>
      </div>

      <form
        onSubmit={(e) => void ctrl.handleSubmit(e)}
        className="grid gap-6 lg:grid-cols-12"
        noValidate
      >
        <div className="flex flex-col gap-4 lg:col-span-7">
          <TourScheduleFields
            options={options}
            selectedOptionId={selectedOptionId}
            scheduleDates={ctrl.selection.scheduleDates}
            todayIso={ctrl.selection.todayIso}
            startDate={ctrl.selection.startDate}
            quantityText={ctrl.selection.quantityText}
            minGuests={ctrl.selection.minGuests}
            maxGuests={ctrl.selection.maxGuests}
            remainingForSelectedDate={
              ctrl.availability?.remainingQuantity ??
              ctrl.selection.selectedSchedule?.remainingQuantity ??
              null
            }
            bookingRules={ctrl.selection.bookingRules}
            errors={ctrl.selection.selectionErrors}
            onSelectOptionId={onSelectOptionId}
            onStartDateChange={ctrl.selection.setStartDate}
            onQuantityChange={ctrl.selection.setQuantityText}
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
            serviceType="TOUR"
            submitLabel="Xác nhận đặt tour"
            submitDisabled={
              ctrl.submit.submitting ||
              ctrl.checkingAvailability ||
              !ctrl.availability?.available ||
              Boolean(ctrl.submit.priceChange) ||
              Boolean(ctrl.submit.pendingBooking) ||
              Object.keys(ctrl.selection.selectionErrors).length > 0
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
          <TourBookingSummary
            tourName={tourName}
            durationDays={durationDays}
            selectedOption={ctrl.selection.selectedOption}
            startDate={ctrl.selection.startDate}
            quantity={
              Number.isInteger(ctrl.parsedQuantity) && ctrl.parsedQuantity > 0
                ? ctrl.parsedQuantity
                : 1
            }
            hasValidDate={ctrl.hasValidDate}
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
