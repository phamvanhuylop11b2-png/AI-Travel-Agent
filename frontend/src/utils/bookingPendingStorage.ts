import type { ServiceType } from "@/api/serviceApi";
import { generateIdempotencyKey } from "@/utils/bookingKey";

const BOOKING_SESSION_KEY = "travel_ai_booking_session_id";
const PENDING_BOOKING_PREFIX = "travel_ai_pending_booking_v1:";
export const DEFAULT_IDEMPOTENCY_TTL_HOURS = 24;

export type PendingBookingStatus =
  | "PENDING_NETWORK"
  | "NOT_FOUND_YET"
  | "EXPIRED";

/**
 * Thông tin tối thiểu của yêu cầu đặt đang chờ được lưu tạm trong sessionStorage.
 * Tuyệt đối không lưu mật khẩu, token quản trị hoặc thông tin cá nhân (họ tên, SĐT, email).
 */
export interface PendingBookingRecord {
  serviceId: string;
  serviceType: ServiceType;
  requestKey: string;
  optionId: string;
  startDate: string;
  endDate: string | null;
  quantity: number;
  expectedTotalVnd: number;
  submittedAt: string;
  status: PendingBookingStatus;
  ownerScope?: string;
}

function getStorageKey(serviceId: string): string {
  return `${PENDING_BOOKING_PREFIX}${serviceId}`;
}

export function getOrCreateBookingSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(BOOKING_SESSION_KEY);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) {
      return existing;
    }
    const created = generateIdempotencyKey();
    window.sessionStorage.setItem(BOOKING_SESSION_KEY, created);
    return created;
  } catch {
    return generateIdempotencyKey();
  }
}

export function saveBookingSessionId(sessionId: string): void {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return;
  try {
    window.sessionStorage.setItem(BOOKING_SESSION_KEY, sessionId);
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

export function isPendingKeyExpired(
  submittedAt: string,
  ttlHours: number = DEFAULT_IDEMPOTENCY_TTL_HOURS
): boolean {
  const submittedMs = Date.parse(submittedAt);
  if (Number.isNaN(submittedMs)) return false;
  return Date.now() - submittedMs > ttlHours * 60 * 60 * 1000;
}

export function loadPendingBooking(
  serviceId: string,
  expectedOwnerScope?: string
): PendingBookingRecord | null {
  if (!serviceId) return null;
  try {
    const raw = window.sessionStorage.getItem(getStorageKey(serviceId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingBookingRecord>;
    if (
      typeof parsed.requestKey !== "string" ||
      typeof parsed.optionId !== "string" ||
      typeof parsed.startDate !== "string" ||
      typeof parsed.quantity !== "number" ||
      typeof parsed.expectedTotalVnd !== "number" ||
      typeof parsed.submittedAt !== "string" ||
      (parsed.serviceType !== "HOTEL" && parsed.serviceType !== "TOUR")
    ) {
      return null;
    }

    const storedOwnerScope =
      typeof parsed.ownerScope === "string" && parsed.ownerScope.length > 0
        ? parsed.ownerScope
        : "guest";

    if (expectedOwnerScope && storedOwnerScope !== expectedOwnerScope) {
      return null;
    }

    const expired = isPendingKeyExpired(parsed.submittedAt);
    const status: PendingBookingStatus = expired
      ? "EXPIRED"
      : parsed.status === "NOT_FOUND_YET" || parsed.status === "EXPIRED"
        ? parsed.status
        : "PENDING_NETWORK";

    return {
      serviceId,
      serviceType: parsed.serviceType,
      requestKey: parsed.requestKey,
      optionId: parsed.optionId,
      startDate: parsed.startDate,
      endDate: typeof parsed.endDate === "string" ? parsed.endDate : null,
      quantity: parsed.quantity,
      expectedTotalVnd: parsed.expectedTotalVnd,
      submittedAt: parsed.submittedAt,
      status,
      ownerScope: storedOwnerScope,
    };
  } catch {
    return null;
  }
}

export function savePendingBooking(record: PendingBookingRecord): void {
  try {
    // Chỉ ghi đúng các trường không chứa thông tin cá nhân
    const sanitized: PendingBookingRecord = {
      serviceId: record.serviceId,
      serviceType: record.serviceType,
      requestKey: record.requestKey,
      optionId: record.optionId,
      startDate: record.startDate,
      endDate: record.endDate,
      quantity: record.quantity,
      expectedTotalVnd: record.expectedTotalVnd,
      submittedAt: record.submittedAt,
      status: record.status,
      ownerScope: record.ownerScope || "guest",
    };
    window.sessionStorage.setItem(
      getStorageKey(record.serviceId),
      JSON.stringify(sanitized)
    );
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

export function clearPendingBooking(serviceId: string): void {
  if (!serviceId) return;
  try {
    window.sessionStorage.removeItem(getStorageKey(serviceId));
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

/**
 * Dọn toàn bộ yêu cầu chờ thuộc tài khoản đã đăng nhập khi đăng xuất hoặc hết phiên,
 * tránh rò rỉ yêu cầu chờ sang tài khoản khác mà vẫn giữ nguyên phiên khách vãng lai.
 */
export function clearUserPendingBookings(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (!key || !key.startsWith(PENDING_BOOKING_PREFIX)) continue;
      const raw = window.sessionStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as { ownerScope?: string };
        if (parsed.ownerScope?.startsWith("user:")) {
          keysToRemove.push(key);
        }
      } catch {
        // Bỏ qua mục không đọc được
      }
    }
    for (const key of keysToRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}
