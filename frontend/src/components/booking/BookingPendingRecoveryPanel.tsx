import { Clock, Loader2, RefreshCw, RotateCcw, SearchCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { PendingBookingRecord } from "@/utils/bookingPendingStorage";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { formatDateTimeVn, formatDateVn } from "@/utils/formatDate";

interface BookingPendingRecoveryPanelProps {
  pending: PendingBookingRecord;
  submitting: boolean;
  checkingStatus: boolean;
  lookupMessage: string | null;
  lookupError: string | null;
  onCheckStatus: () => void;
  onRetry: () => void;
  onStartFresh: () => void;
}

export function BookingPendingRecoveryPanel({
  pending,
  submitting,
  checkingStatus,
  lookupMessage,
  lookupError,
  onCheckStatus,
  onRetry,
  onStartFresh,
}: BookingPendingRecoveryPanelProps) {
  const isExpired = pending.status === "EXPIRED";
  const isHotel = pending.serviceType === "HOTEL";

  return (
    <div
      className="recovery-panel"
      role="status"
      data-testid="booking-recovery-panel"
    >
      <div className="flex items-start gap-2.5">
        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="flex flex-1 flex-col gap-2 text-sm">
          <p className="font-bold text-amber-950">
            {isExpired
              ? "Khóa giao dịch chờ đã quá hạn 24 giờ"
              : "Có yêu cầu đặt dịch vụ đang chờ xác minh kết quả"}
          </p>

          <p className="text-amber-900">
            {isExpired
              ? "Khóa chống lặp của yêu cầu trước đã quá hạn 24 giờ. Bạn hãy kiểm tra lần cuối hoặc tạo yêu cầu đặt mới."
              : "Kết nối bị gián đoạn trước khi nhận phản hồi từ máy chủ. Hệ thống chưa kết luận đặt thành công hay thất bại và đang giữ nguyên mã giao dịch để tránh tạo đơn trùng."}
          </p>

          <dl className="grid gap-1 rounded-md border border-amber-200 bg-white/85 p-3 text-xs text-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted-foreground">Mã giao dịch (Idempotency-Key)</dt>
              <dd className="break-all font-mono font-semibold text-primary">
                {pending.requestKey}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">
                {isHotel ? "Khoảng ngày lưu trú" : "Ngày khởi hành"}
              </dt>
              <dd className="font-medium">
                {isHotel && pending.endDate
                  ? `${formatDateVn(pending.startDate)} → ${formatDateVn(pending.endDate)}`
                  : formatDateVn(pending.startDate)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">
                {isHotel ? "Số phòng" : "Số người lớn"}
              </dt>
              <dd className="font-medium">
                {isHotel ? `${pending.quantity} phòng` : `${pending.quantity} người lớn`}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Tổng tiền đã xác nhận</dt>
              <dd className="font-bold text-primary">
                {formatCurrencyVnd(pending.expectedTotalVnd)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Thời điểm gửi</dt>
              <dd className="text-muted-foreground">
                {formatDateTimeVn(pending.submittedAt)}
              </dd>
            </div>
          </dl>

          {lookupMessage && (
            <p
              className="rounded-md border border-blue-200 bg-blue-50/90 px-3 py-2 text-xs text-blue-900"
              data-testid="booking-lookup-message"
            >
              {lookupMessage}
            </p>
          )}

          {lookupError && (
            <p
              className="rounded-md border border-red-200 bg-red-50/90 px-3 py-2 text-xs text-red-800"
              data-testid="booking-lookup-error"
            >
              {lookupError}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCheckStatus}
              disabled={checkingStatus || submitting}
            >
              {checkingStatus ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang kiểm tra...</span>
                </>
              ) : (
                <>
                  <SearchCheck className="h-4 w-4" />
                  <span>Kiểm tra trạng thái đơn</span>
                </>
              )}
            </Button>

            {!isExpired ? (
              <Button
                type="button"
                size="sm"
                onClick={onRetry}
                disabled={submitting || checkingStatus}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    <span>Thử lại</span>
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={onStartFresh}
                disabled={submitting || checkingStatus}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Tạo yêu cầu đặt mới</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

