import { ArrowLeft, Building2, Compass, MapPin } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { HotelBookingForm } from "@/components/booking/HotelBookingForm";
import { TourBookingForm } from "@/components/booking/TourBookingForm";
import { SafeImage } from "@/components/common/SafeImage";
import {
  EmptyState,
  ErrorState,
  LoadingSpinner,
} from "@/components/common/StateFeedback";
import { ServiceDetailMeta } from "@/components/service/ServiceDetailMeta";
import { ServiceOptionList } from "@/components/service/ServiceOptionList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useServiceDetail } from "@/hooks/useServiceDetail";
import { useVisibilityRefresh } from "@/hooks/useVisibilityRefresh";
import type { AvailabilityPresentation } from "@/utils/availabilityStatus";
import { loadPendingBooking } from "@/utils/bookingPendingStorage";
import { formatServiceTypeLabel } from "@/utils/formatCurrency";

export function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { service, loading, error, notFound, retry, refreshSilently } =
    useServiceDetail(id);
  const [selectedOptionId, setSelectedOptionId] = useState<string>("");
  const [tourBookingOpen, setTourBookingOpen] = useState<boolean>(false);
  const [liveOptionStatus, setLiveOptionStatus] = useState<
    Record<string, AvailabilityPresentation>
  >({});
  const initializedServiceIdRef = useRef<string | null>(null);

  useVisibilityRefresh(refreshSilently, Boolean(id) && !loading);

  useEffect(() => {
    if (!service || service.options.length === 0) {
      initializedServiceIdRef.current = null;
      setLiveOptionStatus({});
      setTourBookingOpen(false);
      setSelectedOptionId("");
      return;
    }

    // Khi refreshSilently cập nhật lại lịch của cùng dịch vụ: giữ nguyên form & lựa chọn của khách
    if (initializedServiceIdRef.current === service.id) {
      setSelectedOptionId((prev) =>
        prev && service.options.some((opt) => opt.id === prev)
          ? prev
          : (service.options.find((opt) => opt.unitPriceVnd !== null) ??
              service.options[0]).id
      );
      return;
    }

    initializedServiceIdRef.current = service.id;
    setLiveOptionStatus({});

    const pending = loadPendingBooking(service.id);
    if (pending && service.options.some((opt) => opt.id === pending.optionId)) {
      setSelectedOptionId(pending.optionId);
      setTourBookingOpen(service.type === "TOUR");
      return;
    }

    setTourBookingOpen(false);
    const defaultOption =
      service.options.find((opt) => opt.unitPriceVnd !== null) ??
      service.options[0];
    setSelectedOptionId(defaultOption.id);
  }, [service]);

  const handleAvailabilitySync = useCallback(
    (optionId: string, presentation: AvailabilityPresentation | null) => {
      setLiveOptionStatus((prev) => {
        if (!presentation) {
          if (!(optionId in prev)) return prev;
          const next = { ...prev };
          delete next[optionId];
          return next;
        }
        const curr = prev[optionId];
        if (
          curr &&
          curr.kind === presentation.kind &&
          curr.label === presentation.label &&
          curr.remainingQuantity === presentation.remainingQuantity
        ) {
          return prev;
        }
        return { ...prev, [optionId]: presentation };
      });
    },
    []
  );

  if (loading) {
    return <LoadingSpinner label="Đang tải chi tiết dịch vụ..." />;
  }

  if (notFound) {
    return (
      <EmptyState
        title="Không tìm thấy dịch vụ"
        description="Dịch vụ này không tồn tại hoặc đã ngừng cung cấp trên hệ thống."
        actionLabel="Quay lại danh sách dịch vụ"
        onAction={() => navigate(ROUTES.SERVICES)}
      />
    );
  }

  if (error || !service) {
    return (
      <ErrorState
        message={error || "Không thể tải thông tin dịch vụ."}
        onRetry={retry}
      />
    );
  }

  const isHotel = service.type === "HOTEL";
  const backRoute = isHotel ? ROUTES.HOTELS : ROUTES.TOURS;
  const backLabel = isHotel
    ? "Quay lại danh sách khách sạn"
    : "Quay lại danh sách tour";

  const openTourBooking = (optionId?: string) => {
    if (optionId) setSelectedOptionId(optionId);
    setTourBookingOpen(true);
    window.setTimeout(() => {
      document
        .getElementById("tour-booking-section")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" asChild>
          <Link to={backRoute}>
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </Link>
        </Button>
      </div>

      <section className="surface-card overflow-hidden">
        <div className="relative aspect-[16/9] max-h-[420px] w-full bg-muted">
          <SafeImage
            src={service.imageUrl}
            alt={service.imageAttribution?.alt || service.name}
            className="h-full w-full object-cover"
          />
          {(!service.imageUrl || service.imageAttribution?.isIllustrative !== false) && (
            <div className="absolute bottom-3 right-3">
              <Badge variant="outline" className="badge-surface-overlay">
                {service.imageAttribution?.label || "Ảnh minh họa"}
              </Badge>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isHotel ? "default" : "secondary"}>
                {isHotel ? (
                  <Building2 className="h-3.5 w-3.5" />
                ) : (
                  <Compass className="h-3.5 w-3.5" />
                )}
                <span>{formatServiceTypeLabel(service.type)}</span>
              </Badge>
              <Badge variant="outline">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                <span>{service.area}</span>
              </Badge>
            </div>

            {!isHotel && service.options.length > 0 && (
              <Button type="button" onClick={() => openTourBooking()}>
                <Compass className="h-4 w-4" />
                <span>Đặt tour</span>
              </Button>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {service.name}
          </h1>

          {service.imageAttribution && (
            <p className="text-xs text-muted-foreground">
              {service.imageAttribution.label || "Ảnh minh họa"}:{" "}
              {service.imageAttribution.title || service.name}
              {service.imageAttribution.author
                ? ` — Nguồn/Tác giả: ${service.imageAttribution.author}`
                : ""}
              {service.imageAttribution.sourceName
                ? ` (${service.imageAttribution.sourceName})`
                : ""}
              {service.imageAttribution.license
                ? ` · Giấy phép: ${service.imageAttribution.license}`
                : ""}
              {service.imageAttribution.sourceUrl && (
                <>
                  {" · "}
                  <a
                    href={service.imageAttribution.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline"
                  >
                    Xem nguồn ảnh
                  </a>
                </>
              )}
              .
            </p>
          )}
        </div>
      </section>

      <ServiceDetailMeta service={service} />

      <ServiceOptionList
        serviceType={service.type}
        options={service.options}
        selectedOptionId={selectedOptionId}
        liveStatusByOptionId={liveOptionStatus}
        onSelectOption={(optId) => {
          if (isHotel) {
            setSelectedOptionId(optId);
            document
              .getElementById("hotel-booking-section")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          } else {
            openTourBooking(optId);
          }
        }}
      />

      {isHotel && (
        <HotelBookingForm
          serviceId={service.id}
          hotelName={service.name}
          options={service.options}
          selectedOptionId={selectedOptionId}
          onSelectOptionId={setSelectedOptionId}
          onAvailabilityChange={handleAvailabilitySync}
        />
      )}

      {!isHotel && tourBookingOpen && (
        <TourBookingForm
          serviceId={service.id}
          tourName={service.name}
          durationDays={service.durationDays}
          conditions={service.conditions}
          options={service.options}
          selectedOptionId={selectedOptionId}
          onSelectOptionId={setSelectedOptionId}
          onAvailabilityChange={handleAvailabilitySync}
        />
      )}
    </div>
  );
}
