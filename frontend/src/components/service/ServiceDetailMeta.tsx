import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Mail,
  MapPin,
  Phone,
} from "lucide-react";
import type { ServiceDetail } from "@/api/serviceApi";
import { Badge } from "@/components/ui/Badge";

interface ServiceDetailMetaProps {
  service: ServiceDetail;
}

export function ServiceDetailMeta({ service }: ServiceDetailMetaProps) {
  const isHotel = service.type === "HOTEL";

  return (
    <div className="flex flex-col gap-6">
      <section className="surface-card flex flex-col gap-4 p-5">
        <h2 className="text-lg font-bold text-foreground">Thông tin chung</h2>

        {service.description && (
          <p className="text-sm leading-relaxed text-foreground">
            {service.description}
          </p>
        )}

        <div className="grid gap-3 text-sm sm:grid-cols-2">
          {service.address && (
            <div className="flex items-start gap-2 text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <div className="font-medium text-foreground">Địa chỉ</div>
                <div>{service.address}</div>
                {service.addressNote && (
                  <p className="mt-1 text-xs text-warning-foreground">
                    Lưu ý: {service.addressNote}
                  </p>
                )}
              </div>
            </div>
          )}

          {(service.contactPhone || service.contactEmail) && (
            <div className="flex flex-col gap-2 text-muted-foreground">
              {service.contactPhone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-primary" />
                  <span>{service.contactPhone}</span>
                </div>
              )}
              {service.contactEmail && (
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-primary" />
                  <span className="break-all">{service.contactEmail}</span>
                </div>
              )}
            </div>
          )}

          {!isHotel && service.durationDays && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Thời lượng: <strong className="text-foreground">{service.durationDays} ngày</strong>
              </span>
            </div>
          )}
        </div>

        {isHotel && service.amenities && service.amenities.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Tiện ích nổi bật
            </span>
            <div className="flex flex-wrap gap-2">
              {service.amenities.map((amenity) => (
                <Badge key={amenity} variant="secondary">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  <span>{amenity}</span>
                </Badge>
              ))}
            </div>
          </div>
        )}

        {!isHotel && service.destinations && service.destinations.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Điểm đến trong hành trình
            </span>
            <div className="flex flex-wrap gap-2">
              {service.destinations.map((dest) => (
                <Badge key={dest} variant="outline">
                  {dest}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {service.conditions && (
          <div className="flex items-start gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{service.conditions}</span>
          </div>
        )}
      </section>

      {!isHotel && service.itinerary && service.itinerary.length > 0 && (
        <section className="surface-card flex flex-col gap-4 p-5">
          <h2 className="text-lg font-bold text-foreground">
            Lịch trình dự kiến theo giờ
          </h2>
          <ol className="flex flex-col gap-3">
            {service.itinerary.map((step, idx) => (
              <li
                key={`${step.time}-${idx}`}
                className="flex items-start gap-3 text-sm"
              >
                <Badge variant="default" className="shrink-0">
                  {step.time}
                </Badge>
                <span className="text-foreground">{step.activity}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {service.sourceUrls && service.sourceUrls.length > 0 && (
        <section className="surface-card flex flex-col gap-2 p-5">
          <h2 className="text-sm font-semibold text-foreground">
            Nguồn thông tin tham chiếu
          </h2>
          <div className="flex flex-wrap gap-3">
            {service.sourceUrls.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>{src.label}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

