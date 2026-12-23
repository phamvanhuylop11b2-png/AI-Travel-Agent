import { Building2, Compass, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { ServiceSummary } from "@/api/serviceApi";
import { SafeImage } from "@/components/common/SafeImage";
import { Badge } from "@/components/ui/Badge";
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

  return (
    <Link
      to={`/services/${service.id}`}
      className="surface-card service-card-link"
    >
      <div className="service-card-media">
        <SafeImage src={service.imageUrl} alt={imageAlt} />
        <div className="absolute left-3 top-3">
          <Badge variant={isHotel ? "default" : "secondary"}>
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
            <Badge variant="outline" className="bg-white/90 text-[11px]">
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

        <h3 className="line-clamp-2 text-base font-semibold text-foreground">
          {service.name}
        </h3>

        {service.address && (
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {service.address}
          </p>
        )}

        <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3">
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
              {service.fromPriceStatus === "REFERENCE" && (
                <Badge variant="secondary" className="w-fit text-[11px]">
                  Giá tham khảo
                </Badge>
              )}
              {service.fromPriceStatus === "VERIFIED" && (
                <Badge variant="success" className="w-fit text-[11px]">
                  Giá đã xác minh
                </Badge>
              )}
            </>
          ) : (
            <Badge variant="warning" className="w-fit">
              Giá chưa xác minh — Liên hệ
            </Badge>
          )}
        </div>
      </div>
    </Link>
  );
}
