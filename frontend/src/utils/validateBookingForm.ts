import {
  addDaysIso,
  diffDaysIso,
  formatDateVn,
  getTodayVietnamIso,
} from "@/utils/formatDate";

export const MAX_HOTEL_ROOMS = 10;
export const MAX_STAY_NIGHTS = 60;
export const MAX_ADVANCE_BOOKING_DAYS = 180;

export interface HotelBookingFormState {
  optionId: string;
  startDate: string;
  endDate: string;
  quantity: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
}

export interface HotelBookingFieldErrors {
  optionId?: string;
  startDate?: string;
  endDate?: string;
  quantity?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
}

const PHONE_PATTERN = /^(0|\+84)[0-9]{8,10}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateBookingSelection(
  state: Pick<HotelBookingFormState, "optionId" | "startDate" | "endDate" | "quantity">
): Pick<HotelBookingFieldErrors, "optionId" | "startDate" | "endDate" | "quantity"> {
  const errors: Pick<
    HotelBookingFieldErrors,
    "optionId" | "startDate" | "endDate" | "quantity"
  > = {};
  const today = getTodayVietnamIso();
  const maxAdvanceDate = addDaysIso(today, MAX_ADVANCE_BOOKING_DAYS);

  if (!state.optionId) {
    errors.optionId = "Vui lòng chọn một loại phòng.";
  }

  if (!state.startDate) {
    errors.startDate = "Vui lòng chọn ngày nhận phòng.";
  } else if (state.startDate < today) {
    errors.startDate = "Ngày nhận phòng không được ở trong quá khứ.";
  } else if (state.startDate > maxAdvanceDate) {
    errors.startDate = `Chỉ hỗ trợ đặt phòng trước tối đa ${MAX_ADVANCE_BOOKING_DAYS} ngày (đến ${formatDateVn(maxAdvanceDate)}).`;
  }

  if (!state.endDate) {
    errors.endDate = "Vui lòng chọn ngày trả phòng.";
  } else if (state.endDate > maxAdvanceDate) {
    errors.endDate = `Ngày trả phòng vượt quá giới hạn đặt trước ${MAX_ADVANCE_BOOKING_DAYS} ngày (đến ${formatDateVn(maxAdvanceDate)}).`;
  } else if (state.startDate) {
    const nights = diffDaysIso(state.startDate, state.endDate);
    if (nights <= 0) {
      errors.endDate = "Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 đêm.";
    } else if (nights > MAX_STAY_NIGHTS) {
      errors.endDate = `Số đêm lưu trú tối đa là ${MAX_STAY_NIGHTS} đêm.`;
    }
  }

  const qty = Number(state.quantity);
  if (!state.quantity.trim() || !Number.isInteger(qty) || qty < 1) {
    errors.quantity = "Số phòng phải là số nguyên tối thiểu là 1.";
  } else if (qty > MAX_HOTEL_ROOMS) {
    errors.quantity = `Mỗi đơn đặt tối đa ${MAX_HOTEL_ROOMS} phòng.`;
  }

  return errors;
}

export function validateContactFields(
  state: Pick<HotelBookingFormState, "contactName" | "contactPhone" | "contactEmail">
): Pick<HotelBookingFieldErrors, "contactName" | "contactPhone" | "contactEmail"> {
  const errors: Pick<
    HotelBookingFieldErrors,
    "contactName" | "contactPhone" | "contactEmail"
  > = {};

  const name = state.contactName.trim();
  if (!name) {
    errors.contactName = "Vui lòng nhập họ và tên người liên hệ.";
  } else if (name.length < 2) {
    errors.contactName = "Họ và tên phải có ít nhất 2 ký tự.";
  }

  const normalizedPhone = state.contactPhone.replace(/[\s.-]/g, "");
  if (!normalizedPhone) {
    errors.contactPhone = "Vui lòng nhập số điện thoại liên hệ.";
  } else if (!PHONE_PATTERN.test(normalizedPhone)) {
    errors.contactPhone =
      "Số điện thoại không đúng định dạng Việt Nam (VD: 0912345678).";
  }

  const email = state.contactEmail.trim();
  if (!email) {
    errors.contactEmail = "Vui lòng nhập địa chỉ email để nhận xác nhận.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.contactEmail = "Địa chỉ email không đúng định dạng (VD: ten@email.com).";
  }

  return errors;
}

export function validateHotelBookingForm(
  state: HotelBookingFormState
): HotelBookingFieldErrors {
  return {
    ...validateBookingSelection(state),
    ...validateContactFields(state),
  };
}

