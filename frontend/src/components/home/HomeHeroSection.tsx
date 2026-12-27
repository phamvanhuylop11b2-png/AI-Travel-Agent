import {
  ArrowRight,
  Bot,
  Building2,
  CalendarCheck2,
  Compass,
  MapPin,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { ServiceSummary } from "@/api/serviceApi";
import { SafeImage } from "@/components/common/SafeImage";
import { SearchBar } from "@/components/common/SearchBar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import {
  formatCurrencyVnd,
  formatPriceUnitLabel,
} from "@/utils/formatCurrency";

interface HomeHeroSectionProps {
  searchKeyword: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: (keyword: string) => void;
  highlightHotel: ServiceSummary | null;
  highlightTour: ServiceSummary | null;
  loading: boolean;
}

function openFloatingAiChat(): void {
  window.dispatchEvent(new CustomEvent("travel-ai:open-chat"));
}

function HeroShowcaseCard({
  service,
  badgeLabel,
  loading,
}: {
  service: ServiceSummary | null;
  badgeLabel: string;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="hero-showcase-side p-4">
        <div className="skeleton-pulse aspect-[16/10] w-full rounded-xl" />
        <div className="mt-3 flex flex-col gap-2">
          <div className="skeleton-pulse h-4 w-24 rounded" />
          <div className="skeleton-pulse h-5 w-4/5 rounded" />
          <div className="skeleton-pulse h-4 w-1/2 rounded" />
        </div>
      </div>
    );
  }

  if (!service) return null;

  const isHotel = service.type === "HOTEL";

  return (
    <Link to={`/services/${service.id}`} className="hero-showcase-side group">
      <div className="hero-showcase-media">
        <SafeImage
          src={service.imageUrl}
          alt={service.imageAttribution?.alt || service.name}
        />
        <div className="absolute left-3 top-3">
          <Badge variant="secondary" className="badge-surface-overlay">
            {isHotel ? (
              <Building2 className="h-3.5 w-3.5 text-primary" />
            ) : (
              <Compass className="h-3.5 w-3.5 text-primary" />
            )}
            <span>{badgeLabel}</span>
          </Badge>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 p-4">
        <div className="flex items-center gap-1 text-xs font-medium text-primary">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{service.area}</span>
        </div>
        <h3 className="line-clamp-1 text-base font-semibold text-foreground">
          {service.name}
        </h3>
        <div className="mt-1 flex flex-wrap items-baseline gap-1 text-sm">
          {service.fromPriceVnd !== null ? (
            <>
              <span className="font-bold text-primary">
                {formatCurrencyVnd(service.fromPriceVnd)}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatPriceUnitLabel(service.priceUnit)}
              </span>
            </>
          ) : (
            <span className="text-xs font-medium text-warning-foreground">
              Chưa xác minh giá – Liên hệ
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function HomeHeroSection({
  searchKeyword,
  onSearchChange,
  onSearchSubmit,
  highlightHotel,
  highlightTour,
  loading,
}: HomeHeroSectionProps) {
  return (
    <section className="hero-ai-section">
      <div className="flex flex-col items-center gap-3.5 text-center sm:gap-4">
        <span className="hero-ai-badge">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>AI Travel · Thái Nguyên</span>
        </span>

        <h1 className="hero-ai-heading">
          Khám phá <span className="whitespace-nowrap">Thái Nguyên</span> cùng{" "}
          <span className="whitespace-nowrap">AI Agent</span>
        </h1>

        <p className="hero-ai-subtitle">
          Trợ lý du lịch thông minh giúp bạn tìm khách sạn, khám phá tour và đặt
          dịch vụ dễ dàng.
        </p>

        <div className="hero-cta-row pt-1">
          <Button
            variant="secondary"
            asChild
            className="hero-cta-button"
          >
            <Link to={ROUTES.SERVICES}>Khám phá dịch vụ</Link>
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={openFloatingAiChat}
            className="hero-cta-button"
            data-testid="hero-open-ai-chat"
          >
            <span>Trò chuyện với AI</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="hero-search-shell mt-2">
          <SearchBar
            value={searchKeyword}
            onChange={onSearchChange}
            onSubmit={onSearchSubmit}
            placeholder="Nhập tên khách sạn, tour hoặc khu vực (VD: Hồ Núi Cốc)..."
            submitLabel="Tìm dịch vụ"
          />
        </div>
      </div>

      {/* Cụm 3 thẻ minh họa du lịch AI nổi trên nền ánh sáng tím hồng */}
      <div className="hero-showcase-stage">
        <div className="hero-showcase-glow" aria-hidden="true" />

        <HeroShowcaseCard
          service={highlightHotel}
          badgeLabel="Khách sạn nổi bật"
          loading={loading}
        />

        <div className="hero-showcase-center">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="user-avatar h-10 w-10">
                <Bot className="h-5 w-5" />
              </span>
              <div className="text-left">
                <h2 className="text-base font-semibold text-foreground">
                  Trợ lý du lịch AI Thái Nguyên
                </h2>
                <p className="text-xs text-muted-foreground">
                  Tư vấn lịch trình & hỗ trợ đặt dịch vụ minh bạch
                </p>
              </div>
            </div>
            <Badge variant="secondary" className="shrink-0">
              AI Agent
            </Badge>
          </div>

          <div className="flex flex-col gap-2 text-left">
            <div className="hero-ai-pill-row">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>
                Tra cứu trực tiếp danh mục khách sạn, tour Hồ Núi Cốc & ATK Định
                Hóa có nguồn đối chiếu.
              </span>
            </div>
            <div className="hero-ai-pill-row">
              <CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>
                Kiểm tra tồn phòng, số chỗ tour và tổng tiền VNĐ theo thời gian
                thực trước khi xác nhận.
              </span>
            </div>
            <div className="hero-ai-pill-row">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>
                Chống đặt vượt chỗ, chống trùng đơn và theo dõi lịch sử ngay
                trong tài khoản của bạn.
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="default"
            onClick={openFloatingAiChat}
            className="w-full"
          >
            <Bot className="h-4 w-4" />
            <span>Mở khung Trợ lý AI</span>
          </Button>
        </div>

        <HeroShowcaseCard
          service={highlightTour}
          badgeLabel="Tour du lịch nổi bật"
          loading={loading}
        />
      </div>
    </section>
  );
}

