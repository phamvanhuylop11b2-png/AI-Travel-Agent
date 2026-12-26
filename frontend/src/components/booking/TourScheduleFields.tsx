import { Info } from "lucide-react";
import type {
  OptionBookingRules,
  ServiceOption,
  TourScheduleDate,
} from "@/api/serviceApi";
import { formatScheduleSlotStatus } from "@/utils/availabilityStatus";
import { cn } from "@/utils/classNames";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { addDaysIso, formatDateVn } from "@/utils/formatDate";
import { MAX_ADVANCE_BOOKING_DAYS } from "@/utils/validateBookingForm";
import type { TourBookingFieldErrors } from "@/utils/validateTourBooking";

interface TourScheduleFieldsProps {
  options: ServiceOption[];
  selectedOptionId: string;
  scheduleDates: TourScheduleDate[];
  todayIso: string;
  startDate: string;
  quantityText: string;
  minGuests: number;
  maxGuests: number | null;
  remainingForSelectedDate: number | null;
  bookingRules: OptionBookingRules | null;
  errors: Pick<TourBookingFieldErrors, "optionId" | "startDate" | "quantity">;
  onSelectOptionId: (optionId: string) => void;
  onStartDateChange: (value: string) => void;
  onQuantityChange: (value: string) => void;
}

export function TourScheduleFields({
  options,
  selectedOptionId,
  scheduleDates,
  todayIso,
  startDate,
  quantityText,
  minGuests,
  maxGuests,
  remainingForSelectedDate,
  bookingRules,
  errors,
  onSelectOptionId,
  onStartDateChange,
  onQuantityChange,
}: TourScheduleFieldsProps) {
  const effectiveMax =
    maxGuests !== null && remainingForSelectedDate !== null
      ? Math.min(maxGuests, remainingForSelectedDate)
      : maxGuests ??
        (remainingForSelectedDate && remainingForSelectedDate > 0
          ? remainingForSelectedDate
          : undefined);

  const selectedSlot = formatScheduleSlotStatus("TOUR", remainingForSelectedDate);
  const guestHintParts: string[] = [];
  if (minGuests > 1) guestHintParts.push(`tối thiểu ${minGuests}`);
  if (maxGuests !== null) guestHintParts.push(`tối đa ${maxGuests}`);
  if (selectedSlot) {
    guestHintParts.push(selectedSlot.label.toLowerCase());
  }
  const guestRangeHint =
    guestHintParts.length > 0 ? ` (${guestHintParts.join(", ")})` : "";

  return (
    <>
      {options.length > 1 && (
        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Suất / gói tour *</span>
          <select
            value={selectedOptionId}
            onChange={(e) => onSelectOptionId(e.target.value)}
            className={cn("form-field", errors.optionId && "form-field-error")}
          >
            {options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name} —{" "}
                {opt.unitPriceVnd !== null
                  ? `${formatCurrencyVnd(opt.unitPriceVnd)} / người lớn`
                  : "Chưa xác minh giá – Vui lòng liên hệ"}
              </option>
            ))}
          </select>
          {errors.optionId && (
            <span className="field-error-text">{errors.optionId}</span>
          )}
        </label>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Ngày khởi hành *</span>
          {scheduleDates.length > 0 ? (
            <select
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className={cn("form-field", errors.startDate && "form-field-error")}
            >
              <option value="">-- Chọn ngày khởi hành --</option>
              {scheduleDates.map((item) => {
                const slot = formatScheduleSlotStatus(
                  "TOUR",
                  item.remainingQuantity
                );
                return (
                  <option key={item.date} value={item.date}>
                    {formatDateVn(item.date)} —{" "}
                    {slot ? slot.label : "Chưa có lịch khởi hành"}
                  </option>
                );
              })}
            </select>
          ) : (
            <input
              type="date"
              min={todayIso}
              max={addDaysIso(todayIso, MAX_ADVANCE_BOOKING_DAYS)}
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className={cn("form-field", errors.startDate && "form-field-error")}
            />
          )}
          {errors.startDate && (
            <span className="field-error-text">{errors.startDate}</span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Số người lớn{guestRangeHint} *</span>
          <input
            type="number"
            min={1}
            max={effectiveMax}
            step={1}
            value={quantityText}
            onChange={(e) => onQuantityChange(e.target.value)}
            className={cn("form-field", errors.quantity && "form-field-error")}
          />
          {errors.quantity && (
            <span className="field-error-text">{errors.quantity}</span>
          )}
        </label>
      </div>

      {(bookingRules?.childPricingNotice || bookingRules?.optionalAddon) && (
        <div className="status-box-warning flex items-start gap-2 p-3 text-xs">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="flex flex-col gap-1">
            {bookingRules.childPricingNotice && (
              <p>{bookingRules.childPricingNotice}</p>
            )}
            {bookingRules.optionalAddon && (
              <p>{bookingRules.optionalAddon.note}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
