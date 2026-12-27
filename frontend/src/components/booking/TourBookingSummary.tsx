import { AlertCircle, CheckCircle2, Info, Loader2, RefreshCw } from "lucide-react";
import type { AvailabilityCheckResult } from "@/api/bookingApi";
import type { ServiceOption } from "@/api/serviceApi";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  resolveAvailabilityPresentation,
  type AvailabilityPresentation,
} from "@/utils/availabilityStatus";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { formatDateVn } from "@/utils/formatDate";

interface TourBookingSummaryProps {
  tourName: string;
  durationDays: number | null;
  selectedOption: ServiceOption | null;
  startDate: string;
  quantity: number;
  hasValidDate: boolean;
  availability: AvailabilityCheckResult | null;
  presentation?: AvailabilityPresentation;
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
  hasValidDate,
  availability,
  presentation,
  loading,
  error,
  onRecheck,
}: TourBookingSummaryProps) {
  const status =
    presentation ??
    resolveAvailabilityPresentation({
      serviceType: "TOUR",
      loading,
      hasValidDates: hasValidDate,
      requestedQuantity: quantity,
      priceStatus: selectedOption?.priceStatus,
      availability,
    });

  const priceStatus = availability?.priceStatus ?? selectedOption?.priceStatus;

  return (
    <div className="booking-summary-box flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-foreground">
          Tình trạng chỗ & Tóm tắt đặt tour
        </h3>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onRecheck}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Kiểm tra lại</span>
        </Button>
      </div>

      {loading ? (
        <div
          className="flex items-center gap-2 text-sm text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Đang kiểm tra số chỗ và tính chi phí dự kiến...</span>
        </div>
      ) : error ? (
        <div
          className="status-box-error flex flex-col gap-2 p-3 text-sm"
          role="alert"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRecheck}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={status.badgeVariant}
              data-testid="tour-availability-badge"
            >
              {status.kind === "AVAILABLE" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : status.kind === "NEED_DATES" || status.kind === "NO_SCHEDULE" ? (
                <Info className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              <span>{status.label}</span>
            </Badge>

            {priceStatus === "REFERENCE" && (
              <Badge variant="secondary">Giá tham khảo</Badge>
            )}
            {availability?.isSimulated && (
              <Badge variant="outline">Tồn chỗ mô phỏng</Badge>
            )}
          </div>

          {status.detailMessage && (
            <div
              className={
                status.kind === "SOLD_OUT"
                  ? "status-box-error flex flex-col gap-1 p-2.5 text-xs"
                  : "status-box-warning flex flex-col gap-1 p-2.5 text-xs"
              }
              data-testid="tour-availability-message"
            >
              <p className="font-medium">{status.detailMessage}</p>
              {status.suggestion && <p>{status.suggestion}</p>}
            </div>
          )}

          {status.kind === "NEED_DATES" && (
            <p className="text-sm text-muted-foreground">
              Chọn ngày khởi hành và số người lớn hợp lệ để xem số chỗ còn lại
              và tổng tiền dự kiến.
            </p>
          )}

          {availability && (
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
                  <dd className="text-right font-medium text-foreground">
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
                <dt className="text-muted-foreground">Số người lớn</dt>
                <dd className="font-medium text-foreground">
                  {quantity} người lớn
                </dd>
              </div>
              <div className="booking-summary-row">
                <dt className="text-muted-foreground">Đơn giá / người lớn</dt>
                <dd className="font-medium text-foreground">
                  {availability.unitPriceVnd !== null
                    ? formatCurrencyVnd(availability.unitPriceVnd)
                    : "Chưa xác minh"}
                </dd>
              </div>
              <div className="booking-summary-row booking-summary-total">
                <dt className="font-bold text-foreground">
                  {priceStatus === "REFERENCE"
                    ? "Tổng tiền dự kiến (giá tham khảo)"
                    : "Tổng tiền"}
                </dt>
                <dd className="text-lg font-bold text-primary">
                  {availability.totalAmountVnd !== null
                    ? formatCurrencyVnd(availability.totalAmountVnd)
                    : "Liên hệ / Chưa thể tính"}
                </dd>
              </div>
            </dl>
          )}
        </>
      )}
    </div>
  );
}
