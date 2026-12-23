import { AppError } from "../utils/appError";

export interface OptionalAddonRule {
  name: string;
  minGuests: number;
  requiresSeparateRequest: boolean;
  note: string;
}

export interface OptionBookingRules {
  guestUnit?: "ADULT" | "GUEST" | "ROOM";
  belowMinGuestsAction?: "CONTACT_FOR_QUOTE";
  belowMinGuestsMessage?: string;
  optionalAddon?: OptionalAddonRule;
  childPricingSupported?: boolean;
  childPricingNotice?: string;
}

export interface GuestPolicyViolation {
  statusCode: number;
  code: "MIN_GUESTS_NOT_MET" | "MAX_GUESTS_EXCEEDED";
  reason: "BELOW_MIN_GUESTS" | "EXCEEDS_MAX_GUESTS";
  message: string;
  details: Record<string, unknown>;
}

export interface GuestPolicyEvaluation {
  violation: GuestPolicyViolation | null;
  maxBookableQuantity: number;
  policyNotices: string[];
  addonEligible: boolean | null;
}

export function parseOptionBookingRules(
  raw: unknown
): OptionBookingRules | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  return raw as OptionBookingRules;
}

/**
 * Đánh giá điều kiện số lượng khách/phòng dựa hoàn toàn trên cấu hình phương án trong CSDL
 * (min_guests, max_guests, booking_rules) — không hardcode theo tên dịch vụ.
 */
export function evaluateGuestPolicy(params: {
  serviceType: string;
  quantity: number;
  minGuests: number;
  maxGuests: number | null;
  remainingQuantity: number;
  bookingRules: OptionBookingRules | null;
}): GuestPolicyEvaluation {
  const {
    serviceType,
    quantity,
    minGuests,
    maxGuests,
    remainingQuantity,
    bookingRules,
  } = params;

  const unitLabel = serviceType === "HOTEL" ? "phòng" : "người lớn";
  const maxBookableQuantity =
    maxGuests !== null
      ? Math.max(0, Math.min(maxGuests, remainingQuantity))
      : Math.max(0, remainingQuantity);

  const policyNotices: string[] = [];
  if (bookingRules?.childPricingNotice) {
    policyNotices.push(bookingRules.childPricingNotice);
  }

  let addonEligible: boolean | null = null;
  if (bookingRules?.optionalAddon) {
    addonEligible = quantity >= bookingRules.optionalAddon.minGuests;
    policyNotices.push(bookingRules.optionalAddon.note);
  }

  if (quantity < minGuests) {
    const defaultMsg = `Phương án này áp dụng từ ${minGuests} ${unitLabel} trở lên. Dưới ${minGuests} ${unitLabel}, vui lòng liên hệ để nhận báo giá.`;
    return {
      violation: {
        statusCode: 400,
        code: "MIN_GUESTS_NOT_MET",
        reason: "BELOW_MIN_GUESTS",
        message: bookingRules?.belowMinGuestsMessage || defaultMsg,
        details: {
          minGuests,
          maxGuests,
          requestedQuantity: quantity,
          action: bookingRules?.belowMinGuestsAction ?? "CONTACT_FOR_QUOTE",
        },
      },
      maxBookableQuantity,
      policyNotices,
      addonEligible,
    };
  }

  if (maxGuests !== null && quantity > maxGuests) {
    return {
      violation: {
        statusCode: 400,
        code: "MAX_GUESTS_EXCEEDED",
        reason: "EXCEEDS_MAX_GUESTS",
        message: `Phương án này nhận tối đa ${maxGuests} ${unitLabel} cho mỗi đơn đặt trực tuyến.`,
        details: {
          minGuests,
          maxGuests,
          requestedQuantity: quantity,
        },
      },
      maxBookableQuantity,
      policyNotices,
      addonEligible,
    };
  }

  return {
    violation: null,
    maxBookableQuantity,
    policyNotices,
    addonEligible,
  };
}

export function assertGuestPolicy(params: {
  serviceType: string;
  quantity: number;
  minGuests: number;
  maxGuests: number | null;
  remainingQuantity: number;
  bookingRules: OptionBookingRules | null;
}): void {
  const evaluation = evaluateGuestPolicy(params);
  if (evaluation.violation) {
    throw new AppError(
      evaluation.violation.statusCode,
      evaluation.violation.code,
      evaluation.violation.message,
      [{ field: "quantity", message: evaluation.violation.message }],
      evaluation.violation.details
    );
  }
}

