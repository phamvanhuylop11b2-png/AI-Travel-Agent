import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ServiceType } from "@/api/serviceApi";
import { SearchBar } from "@/components/common/SearchBar";
import {
  EmptyState,
  ErrorState,
  ServiceGridSkeleton,
} from "@/components/common/StateFeedback";
import { PaginationBar } from "@/components/service/PaginationBar";
import { ServiceCard } from "@/components/service/ServiceCard";
import {
  ServiceFilterBar,
  type ServiceFilterValues,
} from "@/components/service/ServiceFilterBar";
import {
  DEFAULT_PAGE_LIMIT,
  SEARCH_DEBOUNCE_MS,
} from "@/constants/appConfig";
import { useAvailableAreas } from "@/hooks/useAvailableAreas";
import { useDebounce } from "@/hooks/useDebounce";
import { useServiceList } from "@/hooks/useServiceList";

interface ServiceCatalogSectionProps {
  title: string;
  subtitle: string;
  fixedType?: ServiceType;
  searchPlaceholder?: string;
}

function parseOptionalPrice(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.floor(num);
}

export function ServiceCatalogSection({
  title,
  subtitle,
  fixedType,
  searchPlaceholder,
}: ServiceCatalogSectionProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  const [keyword, setKeyword] = useState(() => searchParams.get("keyword") ?? "");
  const [area, setArea] = useState(() => searchParams.get("area") ?? "");
  const [minPrice, setMinPrice] = useState(() => searchParams.get("minPriceVnd") ?? "");
  const [maxPrice, setMaxPrice] = useState(() => searchParams.get("maxPriceVnd") ?? "");
  const [selectedType, setSelectedType] = useState<ServiceType | "">(() => {
    const paramType = searchParams.get("type");
    return paramType === "HOTEL" || paramType === "TOUR" ? paramType : "";
  });
  const [page, setPage] = useState(() => {
    const raw = Number(searchParams.get("page") ?? "1");
    return Number.isInteger(raw) && raw >= 1 ? raw : 1;
  });

  // Đồng bộ lại khi điều hướng từ trang chủ với query mới
  useEffect(() => {
    setKeyword(searchParams.get("keyword") ?? "");
    setArea(searchParams.get("area") ?? "");
    setMinPrice(searchParams.get("minPriceVnd") ?? "");
    setMaxPrice(searchParams.get("maxPriceVnd") ?? "");
    const paramType = searchParams.get("type");
    setSelectedType(
      paramType === "HOTEL" || paramType === "TOUR" ? paramType : ""
    );
    const rawPage = Number(searchParams.get("page") ?? "1");
    setPage(Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1);
  }, [searchParams]);

  const debouncedKeyword = useDebounce(keyword, SEARCH_DEBOUNCE_MS);
  const debouncedMinPrice = useDebounce(minPrice, SEARCH_DEBOUNCE_MS);
  const debouncedMaxPrice = useDebounce(maxPrice, SEARCH_DEBOUNCE_MS);

  const minPriceVnd = parseOptionalPrice(debouncedMinPrice);
  const maxPriceVnd = parseOptionalPrice(debouncedMaxPrice);
  const isPriceRangeInvalid =
    minPriceVnd !== undefined &&
    maxPriceVnd !== undefined &&
    minPriceVnd > maxPriceVnd;

  const activeType = fixedType ?? (selectedType || undefined);
  const availableAreas = useAvailableAreas(fixedType);

  const queryParams = useMemo(
    () => ({
      keyword: debouncedKeyword || undefined,
      type: activeType,
      area: area || undefined,
      minPriceVnd: isPriceRangeInvalid ? undefined : minPriceVnd,
      maxPriceVnd: isPriceRangeInvalid ? undefined : maxPriceVnd,
      page,
      limit: DEFAULT_PAGE_LIMIT,
    }),
    [
      debouncedKeyword,
      activeType,
      area,
      isPriceRangeInvalid,
      minPriceVnd,
      maxPriceVnd,
      page,
    ]
  );

  const { items, meta, loading, error, retry } = useServiceList(queryParams);

  const syncUrlParams = (next: {
    keyword?: string;
    area?: string;
    minPrice?: string;
    maxPrice?: string;
    type?: ServiceType | "";
    page?: number;
  }) => {
    const params = new URLSearchParams();
    const nextKw = (next.keyword ?? keyword).trim();
    const nextArea = (next.area ?? area).trim();
    const nextMin = (next.minPrice ?? minPrice).trim();
    const nextMax = (next.maxPrice ?? maxPrice).trim();
    const nextType = fixedType ? "" : (next.type ?? selectedType);
    const nextPage = next.page ?? 1;

    if (nextKw) params.set("keyword", nextKw);
    if (nextArea) params.set("area", nextArea);
    if (nextMin) params.set("minPriceVnd", nextMin);
    if (nextMax) params.set("maxPriceVnd", nextMax);
    if (nextType) params.set("type", nextType);
    if (nextPage > 1) params.set("page", String(nextPage));

    setSearchParams(params, { replace: true });
  };

  const handleFilterChange = (patch: Partial<ServiceFilterValues>) => {
    const nextArea = patch.area !== undefined ? patch.area : area;
    const nextMin = patch.minPrice !== undefined ? patch.minPrice : minPrice;
    const nextMax = patch.maxPrice !== undefined ? patch.maxPrice : maxPrice;
    const nextType = patch.type !== undefined ? patch.type : selectedType;

    setArea(nextArea);
    setMinPrice(nextMin);
    setMaxPrice(nextMax);
    if (!fixedType && patch.type !== undefined) setSelectedType(nextType);
    setPage(1);

    syncUrlParams({
      area: nextArea,
      minPrice: nextMin,
      maxPrice: nextMax,
      type: nextType,
      page: 1,
    });
  };

  const handleKeywordChange = (nextKeyword: string) => {
    setKeyword(nextKeyword);
    setPage(1);
    syncUrlParams({ keyword: nextKeyword, page: 1 });
  };

  const handleResetAll = () => {
    setKeyword("");
    setArea("");
    setMinPrice("");
    setMaxPrice("");
    setSelectedType("");
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    syncUrlParams({ page: nextPage });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>

      <SearchBar
        value={keyword}
        onChange={handleKeywordChange}
        onSubmit={handleKeywordChange}
        placeholder={searchPlaceholder}
        showSubmitButton={false}
      />

      <ServiceFilterBar
        values={{ area, minPrice, maxPrice, type: selectedType }}
        availableAreas={availableAreas}
        showTypeSelector={!fixedType}
        onChange={handleFilterChange}
        onReset={handleResetAll}
        validationMessage={
          isPriceRangeInvalid
            ? "Giá tối thiểu không được lớn hơn giá tối đa."
            : null
        }
      />

      {loading ? (
        <ServiceGridSkeleton count={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={retry} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy dịch vụ phù hợp"
          description="Không có khách sạn hoặc tour nào khớp với điều kiện tìm kiếm và bộ lọc hiện tại."
          actionLabel="Xóa toàn bộ bộ lọc"
          onAction={handleResetAll}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Tìm thấy <strong className="text-foreground">{meta.total}</strong>{" "}
            dịch vụ phù hợp.
          </p>

          <div className="service-grid">
            {items.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>

          <PaginationBar meta={meta} onPageChange={handlePageChange} />
        </>
      )}
    </div>
  );
}

