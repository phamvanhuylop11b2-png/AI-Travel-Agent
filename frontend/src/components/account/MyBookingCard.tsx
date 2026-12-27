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
import { CopyCodeButton } from "@/components/common/CopyCodeButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FALLBACK_IMAGE_URL } from "@/constants/appConfig";
import { cn } from "@/utils/classNames";
import {
  formatBookingSourceLabel,
  formatBookingStatusLabel,
  formatBookingTypeLabel,
} from "@/utils/formatBookingLabels";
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
  const isReferencePrice = booking.option.priceStatus === "REFERENCE";

  return (
    <article
      className={cn(
        "booking-history-card",
        isCancelled && "booking-history-card-cancelled"
      )}
      data-testid="my-booking-card"
      data-booking-id={booking.id}
    >
      <div className="booking-history-thumb">
        <img
          src={imgSrc}
          alt={booking.service.name}
          loading="lazy"
          className={cn(isCancelled && "opacity-75 grayscale-[25%]")}
          onError={() => {
            if (imgSrc !== FALLBACK_IMAGE_URL) {
              setImgSrc(FALLBACK_IMAGE_URL);
            }
          }}
        />
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4 sm:p-5">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={isTour ? "info" : "secondary"}>
                {isTour ? (
                  <Compass className="h-3.5 w-3.5" />
                ) : (
                  <Building2 className="h-3.5 w-3.5" />
                )}
                <span>{formatBookingTypeLabel(booking.service.type)}</span>
              </Badge>
              <Badge variant={isCancelled ? "destructive" : "success"}>
                {formatBookingStatusLabel(booking.status)}
              </Badge>
              <Badge variant="outline">
                {formatBookingSourceLabel(booking.source)}
              </Badge>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2 rounded-xl border border-purple-border bg-purple-bg/60 px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-start">
            <div className="min-w-0 text-xs">
              <span className="text-muted-foreground">Mã đơn: </span>
              <span className="select-all break-all font-mono text-[13px] font-medium text-foreground">
                {booking.id}
              </span>
            </div>
            <CopyCodeButton code={booking.id} compact />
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

        <div className="flex flex-col items-start gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-start sm:gap-6 xl:justify-between">
          <div>
            <div className="text-xs text-muted-foreground">
              {isReferencePrice ? "Tổng tiền dự kiến" : "Tổng tiền"}
            </div>
            <div
              className={cn(
                "text-lg font-bold",
                isCancelled
                  ? "text-muted-foreground line-through"
                  : "text-primary"
              )}
            >
              {formatCurrencyVnd(booking.totalAmountVnd)}
            </div>
          </div>

          <Button
            asChild
            variant={isCancelled ? "secondary" : "default"}
            size="default"
          >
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

