import { ServiceCatalogSection } from "@/components/service/ServiceCatalogSection";

export function TourListPage() {
  return (
    <ServiceCatalogSection
      fixedType="TOUR"
      title="Danh sách tour du lịch"
      subtitle="Khám phá các tour tham quan Hồ Núi Cốc và Thái Nguyên kèm lịch trình chi tiết và mức giá theo khách."
      searchPlaceholder="Tìm tên tour hoặc điểm đến..."
    />
  );
}

