import { AlertTriangle, Loader2 } from "lucide-react";
import type { PriceChangedDetails } from "@/api/bookingApi";
import type { ServiceType } from "@/api/serviceApi";
import { Button } from "@/components/ui/Button";
import { formatCurrencyVnd } from "@/utils/formatCurrency";

interface PriceChangedAlertProps {
  serviceType: ServiceType;
  details: PriceChangedDetails;
  submitting: boolean;
  onConfirmNewPrice: () => void;
  onDismiss: () => void;
}

export function PriceChangedAlert({
  serviceType,
  details,
  submitting,
  onConfirmNewPrice,
  onDismiss,
}: PriceChangedAlertProps) {
  const unitLabel =
    serviceType === "HOTEL" ? "Đơn giá mới / phòng / đêm" : "Đơn giá mới / người";

  return (
    <div className="price-changed-box" role="alert">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        <div className="flex flex-1 flex-col gap-2 text-sm">
          <p className="font-bold text-warning-strong">
            Giá dịch vụ vừa thay đổi trước khi xác nhận
          </p>
          <p className="text-warning-foreground">
            Đơn chưa được tạo và hệ thống không tự động áp giá mới. Vui lòng xem
            kỹ mức giá cập nhật bên dưới trước khi xác nhận lại:
          </p>

          <dl className="grid gap-1 rounded-md border border-warning-border bg-card p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Tổng tiền bạn đã xem</dt>
              <dd className="font-medium text-muted-foreground line-through">
                {formatCurrencyVnd(details.expectedTotalVnd)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">{unitLabel}</dt>
              <dd className="font-semibold text-foreground">
                {formatCurrencyVnd(details.currentUnitPriceVnd)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-warning-border pt-1.5">
              <dt className="font-semibold text-warning-strong">Tổng tiền mới</dt>
              <dd className="text-base font-bold text-primary">
                {formatCurrencyVnd(details.currentTotalAmountVnd)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              onClick={onConfirmNewPrice}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <span>Xác nhận với giá mới</span>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onDismiss}
              disabled={submitting}
            >
              Xem lại đơn
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
