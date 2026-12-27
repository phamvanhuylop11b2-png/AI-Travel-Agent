import type { ServiceType } from "@/api/serviceApi";

/**
 * Chuyển đổi mã nghiệp vụ sang nhãn tiếng Việt tự nhiên cho giao diện khách hàng.
 * Chỉ dùng ở tầng hiển thị; không thay đổi enum, API hay dữ liệu CSDL.
 */
export function formatBookingTypeLabel(type: ServiceType): string {
  return type === "HOTEL" ? "Khách sạn" : "Tour du lịch";
}

export function formatBookingStatusLabel(status: string): string {
  if (status === "CONFIRMED") return "Đã xác nhận";
  if (status === "CANCELLED") return "Đã hủy";
  return status;
}

export function formatBookingSourceLabel(source: "MANUAL" | "CHAT" | string): string {
  if (source === "MANUAL") return "Đặt trực tiếp";
  if (source === "CHAT") return "Đặt qua trợ lý AI";
  return source;
}

