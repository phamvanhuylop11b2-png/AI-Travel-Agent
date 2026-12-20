import { cn } from "@/utils/classNames";
import type { HotelBookingFieldErrors } from "@/utils/validateBookingForm";

interface BookingContactFieldsProps {
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  errors: Pick<
    HotelBookingFieldErrors,
    "contactName" | "contactPhone" | "contactEmail"
  >;
  onChangeName: (value: string) => void;
  onChangePhone: (value: string) => void;
  onChangeEmail: (value: string) => void;
  onBlurField: (field: "contactName" | "contactPhone" | "contactEmail") => void;
}

export function BookingContactFields({
  contactName,
  contactPhone,
  contactEmail,
  errors,
  onChangeName,
  onChangePhone,
  onChangeEmail,
  onBlurField,
}: BookingContactFieldsProps) {
  return (
    <div className="border-t border-border pt-4">
      <h3 className="mb-3 text-base font-semibold text-foreground">
        Thông tin liên hệ
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-foreground sm:col-span-2">
          <span>Họ và tên *</span>
          <input
            type="text"
            placeholder="Ví dụ: Nguyễn Văn An"
            value={contactName}
            onChange={(e) => onChangeName(e.target.value)}
            onBlur={() => onBlurField("contactName")}
            className={cn("form-field", errors.contactName && "form-field-error")}
          />
          {errors.contactName && (
            <span className="field-error-text">{errors.contactName}</span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Số điện thoại *</span>
          <input
            type="tel"
            placeholder="Ví dụ: 0912345678"
            value={contactPhone}
            onChange={(e) => onChangePhone(e.target.value)}
            onBlur={() => onBlurField("contactPhone")}
            className={cn("form-field", errors.contactPhone && "form-field-error")}
          />
          {errors.contactPhone && (
            <span className="field-error-text">{errors.contactPhone}</span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
          <span>Email *</span>
          <input
            type="email"
            placeholder="Ví dụ: khachhang@email.com"
            value={contactEmail}
            onChange={(e) => onChangeEmail(e.target.value)}
            onBlur={() => onBlurField("contactEmail")}
            className={cn("form-field", errors.contactEmail && "form-field-error")}
          />
          {errors.contactEmail && (
            <span className="field-error-text">{errors.contactEmail}</span>
          )}
        </label>
      </div>
    </div>
  );
}

