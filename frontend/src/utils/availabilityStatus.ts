import type { AvailabilityCheckResult } from "@/api/bookingApi";
import type { ServiceOption, ServiceType } from "@/api/serviceApi";
import type { BadgeProps } from "@/components/ui/Badge";

export type AvailabilityStatusKind =
  | "LOADING"
  | "AVAILABLE"
  | "INSUFFICIENT"
  | "SOLD_OUT"
  | "NEED_DATES"
  | "NO_SCHEDULE"
  | "UNVERIFIED_PRICE"
  | "POLICY_VIOLATION";

export interface AvailabilityPresentation {
  kind: AvailabilityStatusKind;
  label: string;
  badgeVariant: NonNullable<BadgeProps["variant"]>;
  detailMessage: string | null;
  suggestion: string | null;
  remainingQuantity: number | null;
}

interface ResolveAvailabilityStatusInput {
  serviceType: ServiceType;
  loading?: boolean;
  hasValidDates: boolean;
  requestedQuantity: number;
  priceStatus?: ServiceOption["priceStatus"] | null;
  availability: AvailabilityCheckResult | null;
}

function getSuggestion(serviceType: ServiceType, kind: AvailabilityStatusKind): string | null {
  if (kind === "SOLD_OUT" || kind === "INSUFFICIENT") {
    return serviceType === "HOTEL"
      ? "Gợi ý: Bạn hãy đổi ngày nhận/trả phòng, chọn loại phòng khác hoặc giảm số phòng (dữ liệu bạn nhập vẫn được giữ nguyên)."
      : "Gợi ý: Bạn hãy đổi ngày khởi hành khác hoặc giảm số người tham gia (dữ liệu bạn nhập vẫn được giữ nguyên).";
  }
  if (kind === "UNVERIFIED_PRICE") {
    return "Vui lòng chọn phương án đã có giá hoặc liên hệ trực tiếp để nhận báo giá.";
  }
  if (kind === "NO_SCHEDULE") {
    return serviceType === "HOTEL"
      ? "Vui lòng chọn khoảng ngày khác đang mở lịch phòng."
      : "Vui lòng chọn ngày khởi hành khác đang mở lịch.";
  }
  return null;
}

function asValidNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function formatCardAvailabilityHint(serviceType: ServiceType): string {
  return serviceType === "HOTEL" ? "Chọn ngày để xem phòng" : "Xem lịch khởi hành";
}

export function formatScheduleSlotStatus(
  serviceType: ServiceType,
  remainingQuantity: number | null | undefined
): { label: string; badgeVariant: NonNullable<BadgeProps["variant"]>; isSoldOut: boolean } | null {
  const remaining = asValidNumber(remainingQuantity);
  if (remaining === null) return null;
  if (remaining <= 0) {
    return {
      label: serviceType === "HOTEL" ? "Hết phòng" : "Hết chỗ",
      badgeVariant: "destructive",
      isSoldOut: true,
    };
  }
  const unit = serviceType === "HOTEL" ? "phòng" : "chỗ";
  return { label: `Còn ${remaining} ${unit}`, badgeVariant: "success", isSoldOut: false };
}

export function formatInsufficientAvailability(
  serviceType: ServiceType,
  remainingQuantity: number | null | undefined,
  requestedQuantity?: number | null
): {
  kind: "SOLD_OUT" | "INSUFFICIENT";
  title: string;
  detailMessage: string;
  suggestion: string;
  badgeVariant: "destructive" | "warning";
} {
  const isHotel = serviceType === "HOTEL";
  const unit = isHotel ? "phòng" : "chỗ";
  const suggestion = getSuggestion(serviceType, "INSUFFICIENT")!;
  const remaining = asValidNumber(remainingQuantity);

  if (remaining !== null && remaining <= 0) {
    return {
      kind: "SOLD_OUT",
      title: isHotel ? "Hết phòng" : "Hết chỗ",
      detailMessage: isHotel
        ? "Hiện đã hết phòng cho khoảng ngày bạn chọn."
        : "Ngày khởi hành đã chọn hiện đã hết chỗ.",
      suggestion,
      badgeVariant: "destructive",
    };
  }

  if (remaining !== null && remaining > 0) {
    const reqSuffix =
      typeof requestedQuantity === "number" && requestedQuantity > 0
        ? isHotel
          ? `, bạn đang chọn ${requestedQuantity} phòng`
          : `, bạn đang chọn ${requestedQuantity} người lớn`
        : "";
    const title = isHotel
      ? `Không đủ phòng (chỉ còn ${remaining} phòng)`
      : `Không đủ chỗ (chỉ còn ${remaining} chỗ)`;
    return {
      kind: "INSUFFICIENT",
      title,
      detailMessage: isHotel
        ? `Không đủ phòng (chỉ còn ${remaining} phòng${reqSuffix}).`
        : `Không đủ chỗ (chỉ còn ${remaining} ${unit}${reqSuffix}).`,
      suggestion,
      badgeVariant: "warning",
    };
  }

  return {
    kind: "INSUFFICIENT",
    title: isHotel ? "Không đủ phòng" : "Không đủ chỗ",
    detailMessage: isHotel
      ? "Số phòng còn lại hiện không đủ cho yêu cầu của bạn."
      : "Số chỗ còn lại hiện không đủ cho yêu cầu của bạn.",
    suggestion,
    badgeVariant: "warning",
  };
}

export function resolveAvailabilityPresentation(
  input: ResolveAvailabilityStatusInput
): AvailabilityPresentation {
  const { serviceType, loading, hasValidDates, requestedQuantity, availability } = input;
  const isHotel = serviceType === "HOTEL";
  const unit = isHotel ? "phòng" : "chỗ";
  const effectivePriceStatus = availability?.priceStatus ?? input.priceStatus;
  const remaining = asValidNumber(availability?.remainingQuantity);

  if (loading) {
    return {
      kind: "LOADING",
      label: isHotel ? "Đang kiểm tra phòng..." : "Đang kiểm tra chỗ...",
      badgeVariant: "secondary",
      detailMessage: null,
      suggestion: null,
      remainingQuantity: null,
    };
  }

  if (effectivePriceStatus === "UNVERIFIED" || availability?.reason === "PRICE_UNVERIFIED") {
    return {
      kind: "UNVERIFIED_PRICE",
      label: "Chưa xác minh giá – Vui lòng liên hệ",
      badgeVariant: "warning",
      detailMessage:
        availability?.message ||
        "Phương án này chưa có giá xác minh. Vui lòng liên hệ trực tiếp để nhận báo giá.",
      suggestion: getSuggestion(serviceType, "UNVERIFIED_PRICE"),
      remainingQuantity: remaining,
    };
  }

  if (!hasValidDates || !availability) {
    return {
      kind: "NEED_DATES",
      label: isHotel ? "Chọn ngày để kiểm tra phòng" : "Chọn ngày khởi hành để kiểm tra",
      badgeVariant: "outline",
      detailMessage: null,
      suggestion: null,
      remainingQuantity: null,
    };
  }

  if (availability.reason === "SCHEDULE_NOT_OPEN") {
    return {
      kind: "NO_SCHEDULE",
      label: isHotel ? "Chưa có lịch phòng" : "Chưa có lịch khởi hành",
      badgeVariant: "outline",
      detailMessage:
        availability.message ||
        (isHotel
          ? "Chưa có lịch phòng cho khoảng ngày đã chọn."
          : "Chưa có lịch khởi hành cho ngày đã chọn."),
      suggestion: getSuggestion(serviceType, "NO_SCHEDULE"),
      remainingQuantity: null,
    };
  }

  if (availability.reason === "BELOW_MIN_GUESTS" || availability.reason === "EXCEEDS_MAX_GUESTS") {
    const isBelow = availability.reason === "BELOW_MIN_GUESTS";
    return {
      kind: "POLICY_VIOLATION",
      label: isBelow
        ? `Áp dụng từ ${availability.minGuests ?? 1} khách — Liên hệ báo giá`
        : `Vượt quá tối đa ${availability.maxGuests} khách`,
      badgeVariant: "warning",
      detailMessage:
        availability.message ||
        (isBelow
          ? `Suất tour áp dụng từ ${availability.minGuests ?? 1} khách trở lên. Vui lòng liên hệ báo giá.`
          : `Suất tour nhận tối đa ${availability.maxGuests} khách mỗi đơn.`),
      suggestion: isBelow
        ? "Gợi ý: Tăng số lượng khách đạt ngưỡng áp dụng hoặc liên hệ trực tiếp để nhận báo giá đoàn riêng."
        : "Gợi ý: Giảm số khách trong giới hạn cho phép hoặc liên hệ đặt đoàn riêng.",
      remainingQuantity: remaining,
    };
  }

  if (remaining !== null) {
    if (remaining <= 0 || !availability.available || remaining < requestedQuantity) {
      const info = formatInsufficientAvailability(serviceType, remaining, requestedQuantity);
      return {
        kind: info.kind,
        label: info.title,
        badgeVariant: info.badgeVariant,
        detailMessage: info.detailMessage,
        suggestion: info.suggestion,
        remainingQuantity: remaining,
      };
    }

    return {
      kind: "AVAILABLE",
      label: `Còn ${remaining} ${unit}`,
      badgeVariant: "success",
      detailMessage: null,
      suggestion: null,
      remainingQuantity: remaining,
    };
  }

  return {
    kind: "NEED_DATES",
    label: isHotel ? "Chọn ngày để kiểm tra phòng" : "Chọn ngày khởi hành để kiểm tra",
    badgeVariant: "outline",
    detailMessage: availability.message ?? null,
    suggestion: null,
    remainingQuantity: null,
  };
}
