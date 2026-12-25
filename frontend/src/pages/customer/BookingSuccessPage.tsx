import {
  Building2,
  CheckCircle2,
  Compass,
  Home,
  Mail,
  Phone,
  User,
  XCircle,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  EmptyState,
  ErrorState,
  LoadingSpinner,
} from "@/components/common/StateFeedback";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useBookingDetail } from "@/hooks/useBookingDetail";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { formatDateTimeVn, formatDateVn } from "@/utils/formatDate";

export function BookingSuccessPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { booking, loading, error, notFound, retry } = useBookingDetail(id);

  if (loading) {
    return <LoadingSpinner label="Đang tải thông tin đơn đặt dịch vụ..." />;
  }

  if (notFound) {
    return (
      <EmptyState
        title="Không tìm thấy đơn đặt dịch vụ"
        description="Mã đơn bạn yêu cầu không tồn tại trên hệ thống."
        actionLabel="Quay về trang chủ"
        onAction={() => navigate(ROUTES.HOME)}
      />
    );
  }

  if (error || !booking) {
    return (
      <ErrorState
        message={error || "Không thể tải thông tin đơn đặt dịch vụ."}
        onRetry={retry}
      />
    );
  }

  const isTour = booking.service.type === "TOUR";
  const isCancelled = booking.status === "CANCELLED";
  const isConfirmed = booking.status === "CONFIRMED";

  const statusBadgeVariant = isCancelled
    ? "destructive"
    : isConfirmed
      ? "success"
      : "warning";

  const statusLabel = isCancelled
    ? `Trạng thái: Đã hủy (${booking.status})`
    : isConfirmed
      ? `Trạng thái: Đã xác nhận (${booking.status})`
      : `Trạng thái: ${booking.status}`;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <section className="surface-card flex flex-col items-center gap-3 p-6 text-center">
        <div
          className={
            isCancelled
              ? "flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600"
              : "flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
          }
        >
          {isCancelled ? (
            <XCircle className="h-8 w-8" />
          ) : (
            <CheckCircle2 className="h-8 w-8" />
          )}
        </div>
        <h1 className="text-2xl font-bold text-foreground">
          {isCancelled
            ? isTour
              ? "Đơn đặt tour đã bị hủy"
              : "Đơn đặt phòng đã bị hủy"
            : isTour
              ? "Đặt tour thành công"
              : "Đặt phòng thành công"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isCancelled
            ? `Đơn đặt ${isTour ? "tour" : "phòng"} này đã được hủy bởi quản trị viên; số ${isTour ? "chỗ" : "phòng"} tương ứng đã được hoàn trả về lịch và đơn giá lịch sử vẫn được giữ nguyên.`
            : `Đơn đặt ${isTour ? "tour" : "phòng"} của bạn đã được ghi nhận trên hệ thống. Vui lòng lưu lại mã đơn bên dưới để tra cứu khi cần.`}
        </p>

        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          <Badge variant={statusBadgeVariant}>{statusLabel}</Badge>
          <Badge variant="outline">Nguồn đặt: {booking.source}</Badge>
          {booking.option.priceStatus === "REFERENCE" && (
            <Badge variant="secondary">Giá tham khảo</Badge>
          )}
        </div>

        <div className="mt-2 w-full rounded-lg border border-border bg-muted px-4 py-3">
          <div className="text-xs text-muted-foreground">
            {isTour ? "Mã đơn đặt tour" : "Mã đơn đặt phòng"}
          </div>
          <div className="mt-0.5 break-all font-mono text-sm font-bold text-primary">
            {booking.id}
          </div>
        </div>
      </section>

      <section className="surface-card flex flex-col gap-4 p-6">
        <div className="flex items-center gap-2 text-primary">
          {isTour ? (
            <Compass className="h-5 w-5" />
          ) : (
            <Building2 className="h-5 w-5" />
          )}
          <h2 className="text-lg font-bold text-foreground">
            {isTour ? "Chi tiết đơn đặt tour" : "Chi tiết đơn đặt phòng"}
          </h2>
        </div>

        <dl className="booking-summary-list text-sm">
          <div className="booking-summary-row">
            <dt className="text-muted-foreground">
              {isTour ? "Tên tour" : "Khách sạn"}
            </dt>
            <dd className="text-right font-semibold text-foreground">
              {booking.service.name} ({booking.service.area})
            </dd>
          </div>
          <div className="booking-summary-row">
            <dt className="text-muted-foreground">
              {isTour ? "Suất tour" : "Loại phòng"}
            </dt>
            <dd className="font-medium text-foreground">{booking.option.name}</dd>
          </div>
          <div className="booking-summary-row">
            <dt className="text-muted-foreground">
              {isTour ? "Ngày khởi hành" : "Ngày nhận phòng"}
            </dt>
            <dd className="font-medium text-foreground">
              {formatDateVn(booking.startDate)}
            </dd>
          </div>

          {!isTour && (
            <>
              <div className="booking-summary-row">
                <dt className="text-muted-foreground">Ngày trả phòng</dt>
                <dd className="font-medium text-foreground">
                  {formatDateVn(booking.endDate)}
                </dd>
              </div>
              <div className="booking-summary-row">
                <dt className="text-muted-foreground">Số đêm</dt>
                <dd className="font-medium text-foreground">
                  {booking.nights !== null ? `${booking.nights} đêm` : "—"}
                </dd>
              </div>
            </>
          )}

          <div className="booking-summary-row">
            <dt className="text-muted-foreground">
              {isTour ? "Số người lớn" : "Số phòng"}
            </dt>
            <dd className="font-medium text-foreground">
              {isTour ? `${booking.quantity} người lớn` : `${booking.quantity} phòng`}
            </dd>
          </div>
          <div className="booking-summary-row">
            <dt className="text-muted-foreground">
              {isTour ? "Đơn giá / người lớn" : "Đơn giá / phòng / đêm"}
            </dt>
            <dd className="font-medium text-foreground">
              {formatCurrencyVnd(booking.unitPriceVnd)}
              {booking.option.priceStatus === "REFERENCE" ? " (Giá tham khảo)" : ""}
            </dd>
          </div>
          <div className="booking-summary-row booking-summary-total">
            <dt className="font-bold text-foreground">Tổng tiền đã chốt</dt>
            <dd className="text-lg font-bold text-primary">
              {formatCurrencyVnd(booking.totalAmountVnd)}
            </dd>
          </div>
          <div className="booking-summary-row">
            <dt className="text-muted-foreground">Thời điểm tạo đơn</dt>
            <dd className="text-xs text-muted-foreground">
              {formatDateTimeVn(booking.createdAt)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="surface-card flex flex-col gap-3 p-6">
        <h2 className="text-lg font-bold text-foreground">Thông tin liên hệ</h2>
        <div className="flex flex-col gap-2 text-sm text-foreground">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <span>{booking.contact.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-primary" />
            <span>{booking.contact.phone}</span>
          </div>
          {booking.contact.email && (
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-primary" />
              <span>{booking.contact.email}</span>
            </div>
          )}
        </div>
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link to={ROUTES.HOME}>
            <Home className="h-4 w-4" />
            <span>Quay về trang chủ</span>
          </Link>
        </Button>
        <Button variant="outline" size="lg" asChild>
          <Link to={isTour ? ROUTES.TOURS : ROUTES.HOTELS}>
            {isTour ? "Xem thêm tour du lịch" : "Xem thêm khách sạn"}
          </Link>
        </Button>
      </div>
    </div>
  );
}

