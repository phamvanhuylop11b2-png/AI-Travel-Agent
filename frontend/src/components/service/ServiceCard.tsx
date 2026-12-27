import { ArrowRight, Building2, CalendarDays, Compass, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { ServiceSummary } from "@/api/serviceApi";
import { SafeImage } from "@/components/common/SafeImage";
import { Badge } from "@/components/ui/Badge";
import { formatCardAvailabilityHint } from "@/utils/availabilityStatus";
import {
  formatCurrencyVnd,
  formatPriceUnitLabel,
  formatServiceTypeLabel,
} from "@/utils/formatCurrency";

interface ServiceCardProps {
  service: ServiceSummary;
}

export function ServiceCard({ service }: ServiceCardProps) {
  const isHotel = service.type === "HOTEL";
  const imageAlt = service.imageAttribution?.alt || service.name;
  const showIllustrativeBadge =
    !service.imageUrl || service.imageAttribution?.isIllustrative !== false;
  const imageBadgeLabel =
    service.imageAttribution?.label || "Ảnh minh họa";
  const availabilityHint = formatCardAvailabilityHint(service.type);

  return (
    <Link
      to={`/services/${service.id}`}
      className="surface-card service-card-link group"
    >
      <div className="service-card-media">
        <SafeImage src={service.imageUrl} alt={imageAlt} />
        <div className="absolute left-3 top-3">
          <Badge variant={isHotel ? "default" : "secondary"} className={!isHotel ? "badge-surface-overlay" : undefined}>
            {isHotel ? (
              <Building2 className="h-3.5 w-3.5" />
            ) : (
              <Compass className="h-3.5 w-3.5" />
            )}
            <span>{formatServiceTypeLabel(service.type)}</span>
          </Badge>
        </div>
        {showIllustrativeBadge && (
          <div className="absolute bottom-2 right-2">
            <Badge variant="outline" className="badge-surface-overlay">
              {imageBadgeLabel}
            </Badge>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{service.area}</span>
        </div>

        <h3 className="line-clamp-2 text-[17px] font-semibold leading-snug text-foreground">
          {service.name}
        </h3>

        {service.address && (
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {service.address}
          </p>
        )}

        <div className="mt-auto flex flex-col gap-2 border-t border-purple-border pt-3">
          {service.fromPriceVnd !== null ? (
            <>
              <div className="flex flex-wrap items-baseline gap-1">
                <span className="text-xs text-muted-foreground">Từ</span>
                <span className="text-base font-bold text-primary">
                  {formatCurrencyVnd(service.fromPriceVnd)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatPriceUnitLabel(service.priceUnit)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {service.fromPriceStatus === "REFERENCE" && (
                  <Badge variant="secondary" className="w-fit">
                    Giá tham khảo
                  </Badge>
                )}
                {service.fromPriceStatus === "VERIFIED" && (
                  <Badge variant="success" className="w-fit">
                    Giá đã xác minh
                  </Badge>
                )}
                <Badge variant="outline" className="w-fit">
                  <CalendarDays className="h-3 w-3 text-primary" />
                  <span>{availabilityHint}</span>
                </Badge>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="warning" className="w-fit">
                Chưa xác minh giá – Vui lòng liên hệ
              </Badge>
              <Badge variant="outline" className="w-fit">
                <CalendarDays className="h-3 w-3 text-primary" />
                <span>{availabilityHint}</span>
              </Badge>
            </div>
          )}

          <div className="flex items-center justify-end gap-1 pt-0.5 text-xs font-semibold text-primary">
            <span>Xem chi tiết</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </div>
        </div>
      </div>
    </Link>
  );
}
