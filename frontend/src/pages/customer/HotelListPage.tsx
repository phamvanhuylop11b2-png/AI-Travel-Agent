import { ServiceCatalogSection } from "@/components/service/ServiceCatalogSection";

export function HotelListPage() {
  return (
    <ServiceCatalogSection
      fixedType="HOTEL"
      title="Danh sách khách sạn"
      subtitle="Tra cứu khách sạn tại Thái Nguyên và Hồ Núi Cốc, lọc theo khu vực và khoảng giá phòng mỗi đêm."
      searchPlaceholder="Tìm tên khách sạn hoặc địa chỉ..."
    />
  );
}

