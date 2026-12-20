import { ServiceCatalogSection } from "@/components/service/ServiceCatalogSection";

export function ServiceListPage() {
  return (
    <ServiceCatalogSection
      title="Kết quả tìm kiếm dịch vụ"
      subtitle="Tìm kiếm và lọc tổng hợp toàn bộ khách sạn và tour du lịch đang hoạt động từ cơ sở dữ liệu."
      searchPlaceholder="Tìm khách sạn, tour theo tên hoặc khu vực..."
    />
  );
}
