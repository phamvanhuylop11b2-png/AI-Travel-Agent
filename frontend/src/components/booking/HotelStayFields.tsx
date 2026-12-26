import type { ServiceOption } from "@/api/serviceApi";
import { cn } from "@/utils/classNames";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { addDaysIso } from "@/utils/formatDate";
import {
  MAX_ADVANCE_BOOKING_DAYS,
  MAX_HOTEL_ROOMS,
  type HotelBookingFieldErrors,
} from "@/utils/validateBookingForm";

interface HotelStayFieldsProps {
  options: ServiceOption[];
  selectedOptionId: string;
  todayIso: string;
  startDate: string;
  endDate: string;
  quantityText: string;
  errors: Pick<
    HotelBookingFieldErrors,
    "optionId" | "startDate" | "endDate" | "quantity"
  >;
  onSelectOptionId: (optionId: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onQuantityChange: (value: string) => void;
}

export function HotelStayFields({
  options,
  selectedOptionId,
  todayIso,
  startDate,
  endDate,
  quantityText,
  errors,
  onSelectOptionId,
  onStartDateChange,
  onEndDateChange,
  onQuantityChange,
}: HotelStayFieldsProps) {
  const maxDateIso = addDaysIso(todayIso, MAX_ADVANCE_BOOKING_DAYS);
  const maxStartIso = addDaysIso(todayIso, MAX_ADVANCE_BOOKING_DAYS - 1);

  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
        <span>Loại phòng *</span>
        <select
          value={selectedOptionId}
          onChange={(e) => onSelectOptionId(e.target.value)}
          className={cn("form-field", errors.optionId && "form-field-error")}
        >
          {options.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.name} —{" "}
              {opt.unitPriceVnd !== null
                ? `${formatCurrencyVnd(opt.unitPriceVnd)} / đêm`
                : "Chưa xác minh giá – Vui lòng liên hệ"}
            </option>
          ))}
        </select>
        {errors.optionId && (
          <span className="field-error-text">{errors.optionId}</span>
        )}
      </label>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Ngày nhận phòng *</span>
          <input
            type="date"
            min={todayIso}
            max={maxStartIso}
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className={cn("form-field", errors.startDate && "form-field-error")}
          />
          {errors.startDate && (
            <span className="field-error-text">{errors.startDate}</span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Ngày trả phòng *</span>
          <input
            type="date"
            min={startDate ? addDaysIso(startDate, 1) : addDaysIso(todayIso, 1)}
            max={maxDateIso}
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className={cn("form-field", errors.endDate && "form-field-error")}
          />
          {errors.endDate && (
            <span className="field-error-text">{errors.endDate}</span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Số phòng (1–{MAX_HOTEL_ROOMS}) *</span>
          <input
            type="number"
            min={1}
            max={MAX_HOTEL_ROOMS}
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

