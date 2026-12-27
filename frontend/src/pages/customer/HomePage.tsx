import { ArrowRight, Building2, Compass, MapPin } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SafeImage } from "@/components/common/SafeImage";
import {
  EmptyState,
  ErrorState,
  ServiceGridSkeleton,
} from "@/components/common/StateFeedback";
import { HomeHeroSection } from "@/components/home/HomeHeroSection";
import { ServiceCard } from "@/components/service/ServiceCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useHomeData } from "@/hooks/useHomeData";

export function HomePage() {
  const navigate = useNavigate();
  const [searchKeyword, setSearchKeyword] = useState("");
  const {
    featuredAreas,
    featuredHotels,
    featuredTours,
    loading,
    error,
    retry,
  } = useHomeData();

  const handleHeroSearch = (keyword: string) => {
    const query = keyword ? `?keyword=${encodeURIComponent(keyword)}` : "";
    navigate(`${ROUTES.SERVICES}${query}`);
  };

  return (
    <div className="flex flex-col gap-12">
      <HomeHeroSection
        searchKeyword={searchKeyword}
        onSearchChange={setSearchKeyword}
        onSearchSubmit={handleHeroSearch}
        highlightHotel={featuredHotels[0] ?? null}
        highlightTour={featuredTours[0] ?? null}
        loading={loading}
      />

      {error ? (
        <ErrorState message={error} onRetry={retry} />
      ) : (
        <>
          {/* Địa điểm nổi bật gom nhóm từ dữ liệu API thực tế */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="section-heading">Địa điểm nổi bật</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Gom nhóm trực tiếp theo khu vực hiện có từ dữ liệu dịch vụ.
                </p>
              </div>
            </div>

            {loading ? (
              <ServiceGridSkeleton count={2} />
            ) : featuredAreas.length === 0 ? (
              <EmptyState title="Chưa có dữ liệu địa điểm nổi bật" />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {featuredAreas.map((item) => (
                  <Link
                    key={item.area}
                    to={`${ROUTES.SERVICES}?area=${encodeURIComponent(item.area)}`}
                    className="area-card group"
                  >
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.area}
                      className="hero-banner-image transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="area-card-overlay" />
                    <div className="relative z-10 flex w-full items-end justify-between p-5 text-hero-text">
                      <div>
                        <div className="flex items-center gap-1.5 text-lg font-semibold">
                          <MapPin className="h-5 w-5 text-hero-accent" />
                          <span>{item.area}</span>
                        </div>
                        <p className="mt-1 text-xs text-hero-text-muted">
                          {item.hotelCount} khách sạn · {item.tourCount} tour du lịch
                        </p>
                      </div>
                      <Badge variant="secondary" className="badge-surface-overlay">
                        {item.count} dịch vụ
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Khách sạn nổi bật */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Building2 className="h-6 w-6 text-primary" />
                <h2 className="section-heading">Khách sạn nổi bật</h2>
              </div>
              <Button variant="secondary" size="sm" asChild>
                <Link to={ROUTES.HOTELS}>
                  <span>Xem tất cả khách sạn</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            {loading ? (
              <ServiceGridSkeleton count={4} />
            ) : featuredHotels.length === 0 ? (
              <EmptyState title="Chưa có khách sạn nào đang mở" />
            ) : (
              <div className="service-grid service-grid-4">
                {featuredHotels.map((hotel) => (
                  <ServiceCard key={hotel.id} service={hotel} />
                ))}
              </div>
            )}
          </section>

          {/* Tour du lịch nổi bật */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Compass className="h-6 w-6 text-primary" />
                <h2 className="section-heading">Tour du lịch nổi bật</h2>
              </div>
              <Button variant="secondary" size="sm" asChild>
                <Link to={ROUTES.TOURS}>
                  <span>Xem tất cả tour</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            {loading ? (
              <ServiceGridSkeleton count={2} />
            ) : featuredTours.length === 0 ? (
              <EmptyState title="Chưa có tour nào đang mở" />
            ) : (
              <div className="service-grid">
                {featuredTours.map((tour) => (
                  <ServiceCard key={tour.id} service={tour} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
