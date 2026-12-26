import {
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  Compass,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { BookingDetail } from "@/api/bookingApi";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FALLBACK_IMAGE_URL } from "@/constants/appConfig";
import { formatCurrencyVnd } from "@/utils/formatCurrency";
import { formatDateTimeVn, formatDateVn } from "@/utils/formatDate";

interface MyBookingCardProps {
  booking: BookingDetail;
}

export function MyBookingCard({ booking }: MyBookingCardProps) {
  const [imgSrc, setImgSrc] = useState<string>(
    booking.service.imageUrl || FALLBACK_IMAGE_URL
  );

  const isTour = booking.service.type === "TOUR";
  const isCancelled = booking.status === "CANCELLED";

  return (
    <article
      className="booking-history-card"
      data-testid="my-booking-card"
      data-booking-id={booking.id}
    >
      <div className="booking-history-thumb">
        <img
          src={imgSrc}
          alt={booking.service.name}
          loading="lazy"
          onError={() => {
            if (imgSrc !== FALLBACK_IMAGE_URL) {
              setImgSrc(FALLBACK_IMAGE_URL);
            }
          }}
        />
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4 sm:p-5">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={isTour ? "info" : "secondary"}>
                {isTour ? (
                  <>
                    <Compass className="h-3.5 w-3.5" />
                    <span>Tour (TOUR)</span>
                  </>
                ) : (
                  <>
                    <Building2 className="h-3.5 w-3.5" />
                    <span>Khách sạn (HOTEL)</span>
                  </>
                )}
              </Badge>
              <Badge variant={isCancelled ? "destructive" : "success"}>
                {isCancelled ? "Đã hủy (CANCELLED)" : "Đã xác nhận (CONFIRMED)"}
              </Badge>
              <Badge variant="outline">Nguồn: {booking.source}</Badge>
            </div>
            <span className="font-mono text-xs text-muted-foreground break-all">
              Mã đơn: {booking.id}
            </span>
          </div>

          <div>
            <h2 className="text-base font-bold text-foreground sm:text-lg">
              {booking.service.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              {booking.option.name} · {booking.service.area}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 text-sm text-foreground sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-primary" />
              <span>
                {isTour
                  ? `Khởi hành: ${formatDateVn(booking.startDate)}`
                  : `${formatDateVn(booking.startDate)} → ${formatDateVn(booking.endDate)}${booking.nights ? ` (${booking.nights} đêm)` : ""}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-primary" />
              <span>
                {isTour
                  ? `${booking.quantity} khách`
                  : `${booking.quantity} phòng`}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-2">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>Thời gian đặt: {formatDateTimeVn(booking.createdAt)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div>
            <div className="text-xs text-muted-foreground">Tổng tiền</div>
            <div className="text-lg font-bold text-primary">
              {formatCurrencyVnd(booking.totalAmountVnd)}
            </div>
          </div>

          <Button asChild variant="outline" size="default">
            <Link to={`/bookings/${booking.id}`}>
              <span>Xem chi tiết</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

