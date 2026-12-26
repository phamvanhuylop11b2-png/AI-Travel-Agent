import { ArrowRight, Building2, Compass, MapPin } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SafeImage } from "@/components/common/SafeImage";
import { SearchBar } from "@/components/common/SearchBar";
import {
  EmptyState,
  ErrorState,
  ServiceGridSkeleton,
} from "@/components/common/StateFeedback";
import { ServiceCard } from "@/components/service/ServiceCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useHomeData } from "@/hooks/useHomeData";

export function HomePage() {
  const navigate = useNavigate();
  const [searchKeyword, setSearchKeyword] = useState("");
  const {
    bannerImageUrl,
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
    <div className="flex flex-col gap-10">
      {/* Banner du lịch kèm ô tìm kiếm */}
      <section className="hero-banner">
        <SafeImage
          src={bannerImageUrl}
          alt="Cảnh quan du lịch Thái Nguyên và Hồ Núi Cốc"
          className="hero-banner-image"
        />
        <div className="hero-banner-overlay" />

        <div className="hero-banner-content flex flex-col gap-4">
          <Badge variant="default" className="w-fit">
            Khám phá Thái Nguyên & Hồ Núi Cốc
          </Badge>
          <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-hero-text sm:text-4xl">
            Tìm kiếm khách sạn và tour du lịch đáng tin cậy
          </h1>
          <p className="max-w-xl text-sm text-hero-text-muted sm:text-base">
            Tra cứu trực tiếp danh mục dịch vụ có nguồn xác minh, so sánh hạng
            phòng và lịch trình tour rõ ràng bằng VNĐ.
          </p>

          <div className="hero-search-surface mt-2 max-w-2xl p-2">
            <SearchBar
              value={searchKeyword}
              onChange={setSearchKeyword}
              onSubmit={handleHeroSearch}
              placeholder="Nhập tên khách sạn, tour hoặc khu vực (VD: Hồ Núi Cốc)..."
              submitLabel="Tìm dịch vụ"
            />
          </div>
        </div>
      </section>

      {error ? (
        <ErrorState message={error} onRetry={retry} />
      ) : (
        <>
          {/* Địa điểm nổi bật gom nhóm từ dữ liệu API */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                  Địa điểm nổi bật
                </h2>
                <p className="text-sm text-muted-foreground">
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
                        <div className="flex items-center gap-1.5 text-lg font-bold">
                          <MapPin className="h-5 w-5 text-hero-accent" />
                          <span>{item.area}</span>
                        </div>
                        <p className="mt-1 text-xs text-hero-text-muted">
                          {item.hotelCount} khách sạn · {item.tourCount} tour du lịch
                        </p>
                      </div>
                      <Badge variant="default">{item.count} dịch vụ</Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Khách sạn nổi bật */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" />
                <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                  Khách sạn nổi bật
                </h2>
              </div>
              <Button variant="ghost" size="sm" asChild>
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

          {/* Tour nổi bật */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="h-5 w-5 text-primary" />
                <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                  Tour du lịch nổi bật
                </h2>
              </div>
              <Button variant="ghost" size="sm" asChild>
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
