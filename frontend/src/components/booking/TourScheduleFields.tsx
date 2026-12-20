import type { ServiceOption, TourScheduleDate } from "@/api/serviceApi";
import { cn } from "@/utils/classNames";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { addDaysIso, formatDateVn } from "@/utils/formatDate";
import { MAX_ADVANCE_BOOKING_DAYS } from "@/utils/validateBookingForm";
import {
  MAX_TOUR_GUESTS,
  type TourBookingFieldErrors,
} from "@/utils/validateTourBooking";

interface TourScheduleFieldsProps {
  options: ServiceOption[];
  selectedOptionId: string;
  scheduleDates: TourScheduleDate[];
  todayIso: string;
  startDate: string;
  quantityText: string;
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
  errors,
  onSelectOptionId,
  onStartDateChange,
  onQuantityChange,
}: TourScheduleFieldsProps) {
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
                  ? `${formatCurrencyVnd(opt.unitPriceVnd)} / người`
                  : "Chưa xác minh giá"}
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
              {scheduleDates.map((item) => (
                <option key={item.date} value={item.date}>
                  {formatDateVn(item.date)} —{" "}
                  {item.remainingQuantity > 0
                    ? `Còn ${item.remainingQuantity} chỗ`
                    : "Hết chỗ"}
                </option>
              ))}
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
          <span>Số người (1–{MAX_TOUR_GUESTS}) *</span>
          <input
            type="number"
            min={1}
            max={MAX_TOUR_GUESTS}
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
    </>
  );
}

