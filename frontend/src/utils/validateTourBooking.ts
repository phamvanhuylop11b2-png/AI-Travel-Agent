import { addDaysIso, formatDateVn, getTodayVietnamIso } from "@/utils/formatDate";
import {
  MAX_ADVANCE_BOOKING_DAYS,
  validateContactFields,
  type HotelBookingFieldErrors,
} from "@/utils/validateBookingForm";

export const MAX_TOUR_GUESTS = 30;

export interface TourBookingFormState {
  optionId: string;
  startDate: string;
  quantity: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
}

export type TourBookingFieldErrors = Pick<
  HotelBookingFieldErrors,
  "optionId" | "startDate" | "quantity" | "contactName" | "contactPhone" | "contactEmail"
>;

export function validateTourSelection(
  state: Pick<TourBookingFormState, "optionId" | "startDate" | "quantity">,
  allowedDates?: string[]
): Pick<TourBookingFieldErrors, "optionId" | "startDate" | "quantity"> {
  const errors: Pick<TourBookingFieldErrors, "optionId" | "startDate" | "quantity"> = {};
  const today = getTodayVietnamIso();
  const maxAdvanceDate = addDaysIso(today, MAX_ADVANCE_BOOKING_DAYS);

  if (!state.optionId) {
    errors.optionId = "Vui lòng chọn suất tour.";
  }

  if (!state.startDate) {
    errors.startDate = "Vui lòng chọn ngày khởi hành.";
  } else if (state.startDate < today) {
    errors.startDate = "Ngày khởi hành không được ở trong quá khứ.";
  } else if (state.startDate > maxAdvanceDate) {
    errors.startDate = `Chỉ hỗ trợ đặt tour trước tối đa ${MAX_ADVANCE_BOOKING_DAYS} ngày (đến ${formatDateVn(maxAdvanceDate)}).`;
  } else if (
    allowedDates &&
    allowedDates.length > 0 &&
    !allowedDates.includes(state.startDate)
  ) {
    errors.startDate = "Ngày bạn chọn không nằm trong lịch khởi hành đang mở.";
  }

  const qty = Number(state.quantity);
  if (!state.quantity.trim() || !Number.isInteger(qty) || qty < 1) {
    errors.quantity = "Số người phải là số nguyên tối thiểu là 1.";
  } else if (qty > MAX_TOUR_GUESTS) {
    errors.quantity = `Mỗi đơn đặt trực tuyến tối đa ${MAX_TOUR_GUESTS} khách.`;
  }

  return errors;
}

export function validateTourBookingForm(
  state: TourBookingFormState,
  allowedDates?: string[]
): TourBookingFieldErrors {
  return {
    ...validateTourSelection(state, allowedDates),
    ...validateContactFields(state),
  };
}

