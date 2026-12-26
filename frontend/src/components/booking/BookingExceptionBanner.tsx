import { AlertCircle } from "lucide-react";
import { ApiClientError, getErrorMessage } from "@/api/httpClient";
import type { ServiceType } from "@/api/serviceApi";
import { formatInsufficientAvailability } from "@/utils/availabilityStatus";

interface BookingExceptionBannerProps {
  serviceType: ServiceType;
  error: unknown;
}

function getExceptionPresentation(serviceType: ServiceType, error: unknown): {
  title: string;
  message: string;
  suggestion: string | null;
} {
  const fallbackMessage = getErrorMessage(error);
  const isHotel = serviceType === "HOTEL";

  if (!(error instanceof ApiClientError)) {
    return {
      title: "Không thể hoàn tất đặt dịch vụ",
      message: fallbackMessage,
      suggestion: null,
    };
  }

  if (error.code === "INSUFFICIENT_AVAILABILITY") {
    const remaining =
      typeof error.details?.remainingQuantity === "number"
        ? error.details.remainingQuantity
        : null;
    const requested =
      typeof error.details?.requestedQuantity === "number"
        ? error.details.requestedQuantity
        : null;

    const formatted = formatInsufficientAvailability(
      serviceType,
      remaining,
      requested
    );

    return {
      title: formatted.title,
      message: formatted.detailMessage,
      suggestion: formatted.suggestion,
    };
  }

  if (error.code === "MIN_GUESTS_NOT_MET") {
    return {
      title: "Chưa đạt số khách tối thiểu cho đơn giá tham khảo",
      message: error.message,
      suggestion:
        "Gợi ý: Bạn có thể tăng số lượng khách đạt ngưỡng áp dụng hoặc liên hệ trực tiếp để nhận báo giá đoàn riêng.",
    };
  }

  if (error.code === "MAX_GUESTS_EXCEEDED") {
    return {
      title: "Vượt số khách tối đa cho một đơn",
      message: error.message,
      suggestion:
        "Gợi ý: Bạn hãy giảm số khách trong giới hạn cho phép hoặc liên hệ đặt đoàn riêng.",
    };
  }

  if (error.code === "PRICE_UNVERIFIED") {
    return {
      title: "Chưa xác minh giá – Vui lòng liên hệ",
      message: error.message,
      suggestion:
        "Vui lòng chọn hạng phòng đã có giá hoặc liên hệ trực tiếp khách sạn để nhận báo giá.",
    };
  }

  if (error.code === "INVALID_DATE") {
    return {
      title: "Ngày đặt chưa hợp lệ",
      message: error.message,
      suggestion: isHotel
        ? "Gợi ý: Hãy kiểm tra lại ngày nhận phòng (từ hôm nay) và ngày trả phòng (phải sau ngày nhận phòng)."
        : "Gợi ý: Hãy chọn một ngày nằm trong lịch khởi hành đang mở của tour.",
    };
  }

  if (error.code === "IDEMPOTENCY_KEY_REUSED") {
    return {
      title: "Phiên xác nhận cần làm mới",
      message: error.message,
      suggestion:
        "Hệ thống đã tự cấp lại mã giao dịch mới, bạn chỉ cần bấm xác nhận lại một lần nữa.",
    };
  }

  if (error.code === "IDEMPOTENCY_KEY_EXPIRED") {
    return {
      title: "Khóa giao dịch đã hết hạn sau 24 giờ",
      message: error.message,
      suggestion:
        "Vui lòng kiểm tra trạng thái đơn lần cuối hoặc bấm 'Tạo yêu cầu đặt mới' để gửi yêu cầu với khóa giao dịch mới.",
    };
  }

  if (error.code === "RATE_LIMIT_EXCEEDED") {
    return {
      title: "Thao tác quá nhanh",
      message: error.message,
      suggestion: "Vui lòng đợi vài giây rồi thử kiểm tra lại trạng thái đơn.",
    };
  }

  if (error.code === "NETWORK_ERROR" || error.code === "REQUEST_TIMEOUT") {
    return {
      title: "Kết nối mạng bị gián đoạn",
      message: error.message,
      suggestion:
        "Hãy bấm 'Kiểm tra trạng thái đơn' để xem máy chủ đã ghi đơn chưa, hoặc bấm 'Thử lại' với cùng mã giao dịch để tránh tạo đơn trùng.",
    };
  }

  return {
    title: "Không thể hoàn tất đặt dịch vụ",
    message: error.message,
    suggestion: null,
  };
}

export function BookingExceptionBanner({
  serviceType,
  error,
}: BookingExceptionBannerProps) {
  if (!error) return null;

  const { title, message, suggestion } = getExceptionPresentation(
    serviceType,
    error
  );

  return (
    <div
      className="exception-banner"
      role="alert"
      data-testid="booking-exception-banner"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <div className="flex flex-col gap-1 text-sm">
        <p className="font-semibold text-destructive-strong">{title}</p>
        <p className="text-destructive-strong">{message}</p>
        {suggestion && (
          <p className="text-xs text-destructive-strong opacity-90">
            {suggestion}
          </p>
        )}
      </div>
    </div>
  );
}
