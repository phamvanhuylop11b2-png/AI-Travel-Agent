import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import type { AvailabilityCheckResult } from "@/api/bookingApi";
import type { ServiceOption } from "@/api/serviceApi";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { formatDateVn } from "@/utils/formatDate";

interface TourBookingSummaryProps {
  tourName: string;
  durationDays: number | null;
  selectedOption: ServiceOption | null;
  startDate: string;
  quantity: number;
  availability: AvailabilityCheckResult | null;
  loading: boolean;
  error: string | null;
  onRecheck: () => void;
}

export function TourBookingSummary({
  tourName,
  durationDays,
  selectedOption,
  startDate,
  quantity,
  availability,
  loading,
  error,
  onRecheck,
}: TourBookingSummaryProps) {
  return (
    <div className="booking-summary-box flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-foreground">
          Tình trạng chỗ & Tóm tắt đặt tour
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onRecheck}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Kiểm tra lại</span>
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Đang kiểm tra số chỗ và tính tổng tiền từ máy chủ...</span>
        </div>
      ) : error ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : !availability ? (
        <p className="text-sm text-muted-foreground">
          Chọn ngày khởi hành và số người hợp lệ để xem số chỗ còn lại và tổng
          tiền dự kiến.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {availability.available ? (
              <Badge variant="success">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  Còn chỗ (còn {availability.remainingQuantity} chỗ trống)
                </span>
              </Badge>
            ) : (
              <Badge variant="destructive">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>
                  {availability.reason === "SCHEDULE_NOT_OPEN"
                    ? "Chưa mở lịch khởi hành"
                    : `Hết chỗ / Không đủ chỗ (còn ${availability.remainingQuantity} chỗ)`}
                </span>
              </Badge>
            )}

            {availability.isSimulated && (
              <Badge variant="outline">Tồn chỗ mô phỏng kiểm thử</Badge>
            )}
          </div>

          {!availability.available && availability.message && (
            <div className="flex flex-col gap-1 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              <p className="font-medium">{availability.message}</p>
              {availability.reason === "INSUFFICIENT_AVAILABILITY" && (
                <p>
                  Gợi ý: Bạn có thể đổi ngày khởi hành khác hoặc giảm số người
                  tham gia (thông tin đã nhập vẫn được giữ nguyên).
                </p>
              )}
            </div>
          )}

          <dl className="booking-summary-list text-sm">
            <div className="booking-summary-row">
              <dt className="text-muted-foreground">Tên tour</dt>
              <dd className="text-right font-semibold text-foreground">
                {tourName}
              </dd>
            </div>
            {selectedOption && (
              <div className="booking-summary-row">
                <dt className="text-muted-foreground">Suất tour</dt>
                <dd className="font-medium text-foreground">
                  {selectedOption.name}
                </dd>
              </div>
            )}
            {durationDays && (
              <div className="booking-summary-row">
                <dt className="text-muted-foreground">Thời lượng</dt>
                <dd className="font-medium text-foreground">
                  {durationDays} ngày
                </dd>
              </div>
            )}
            <div className="booking-summary-row">
              <dt className="text-muted-foreground">Ngày khởi hành</dt>
              <dd className="font-medium text-foreground">
                {formatDateVn(startDate)}
              </dd>
            </div>
            <div className="booking-summary-row">
              <dt className="text-muted-foreground">Số người</dt>
              <dd className="font-medium text-foreground">{quantity} khách</dd>
            </div>
            <div className="booking-summary-row">
              <dt className="text-muted-foreground">Đơn giá / người</dt>
              <dd className="font-medium text-foreground">
                {availability.unitPriceVnd !== null
                  ? formatCurrencyVnd(availability.unitPriceVnd)
                  : "Chưa xác minh"}
              </dd>
            </div>
            <div className="booking-summary-row booking-summary-total">
              <dt className="font-bold text-foreground">
                Tổng tiền (máy chủ tính)
              </dt>
              <dd className="text-lg font-bold text-primary">
                {availability.totalAmountVnd !== null
                  ? formatCurrencyVnd(availability.totalAmountVnd)
                  : "Chưa thể tính"}
              </dd>
            </div>
          </dl>
        </>
      )}
    </div>
  );
}

