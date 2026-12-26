export const APP_NAME = "Du lịch Thái Nguyên";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:5000/api/v1";

export const ROUTES = {
  HOME: "/",
  SERVICES: "/services",
  HOTELS: "/hotels",
  TOURS: "/tours",
  SERVICE_DETAIL: "/services/:id",
  BOOKING_DETAIL: "/bookings/:id",
  LOGIN: "/login",
  REGISTER: "/register",
  PROFILE: "/profile",
  MY_BOOKINGS: "/my-bookings",
  ADMIN: "/admin",
} as const;

export const FALLBACK_IMAGE_URL = "/images/placeholder-travel.svg";
export const CURRENCY_LOCALE = "vi-VN";
export const CURRENCY_CODE = "VND";
export const DEFAULT_PAGE_LIMIT = 8;
export const SEARCH_DEBOUNCE_MS = 350;
