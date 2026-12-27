import { RotateCcw, SlidersHorizontal } from "lucide-react";
import type { ServiceType } from "@/api/serviceApi";
import { Button } from "@/components/ui/Button";

export interface ServiceFilterValues {
  area: string;
  minPrice: string;
  maxPrice: string;
  type?: ServiceType | "";
}

interface ServiceFilterBarProps {
  values: ServiceFilterValues;
  availableAreas: string[];
  showTypeSelector?: boolean;
  onChange: (patch: Partial<ServiceFilterValues>) => void;
  onReset: () => void;
  validationMessage?: string | null;
}

const PRICE_PRESETS = [
  { label: "Dưới 500 nghìn", minPrice: "", maxPrice: "500000" },
  { label: "500 nghìn – 1 triệu", minPrice: "500000", maxPrice: "1000000" },
  { label: "Trên 1 triệu", minPrice: "1000000", maxPrice: "" },
];

export function ServiceFilterBar({
  values,
  availableAreas,
  showTypeSelector = false,
  onChange,
  onReset,
  validationMessage,
}: ServiceFilterBarProps) {
  const hasActiveFilter = Boolean(
    values.area || values.minPrice || values.maxPrice || (showTypeSelector && values.type)
  );

  return (
    <div className="surface-card flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          <span>Bộ lọc dịch vụ</span>
        </div>

        {hasActiveFilter && (
          <Button type="button" variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Xóa bộ lọc</span>
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {showTypeSelector && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            <span>Loại dịch vụ</span>
            <select
              value={values.type ?? ""}
              onChange={(e) => onChange({ type: e.target.value as ServiceType | "" })}
              className="form-field"
            >
              <option value="">Tất cả loại</option>
              <option value="HOTEL">Khách sạn</option>
              <option value="TOUR">Tour du lịch</option>
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          <span>Khu vực</span>
          <select
            value={values.area}
            onChange={(e) => onChange({ area: e.target.value })}
            className="form-field"
          >
            <option value="">Tất cả khu vực</option>
            {availableAreas.map((areaName) => (
              <option key={areaName} value={areaName}>
                {areaName}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          <span>Giá tối thiểu (VNĐ)</span>
          <input
            type="number"
            min={0}
            step={50000}
            placeholder="Ví dụ: 300000"
            value={values.minPrice}
            onChange={(e) => onChange({ minPrice: e.target.value })}
            className="form-field"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          <span>Giá tối đa (VNĐ)</span>
          <input
            type="number"
            min={0}
            step={50000}
            placeholder="Ví dụ: 1000000"
            value={values.maxPrice}
            onChange={(e) => onChange({ maxPrice: e.target.value })}
            className="form-field"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Chọn nhanh mức giá:</span>
        {PRICE_PRESETS.map((preset) => {
          const isSelected =
            values.minPrice === preset.minPrice && values.maxPrice === preset.maxPrice;
          return (
            <Button
              key={preset.label}
              type="button"
              size="sm"
              variant={isSelected ? "default" : "secondary"}
              onClick={() =>
                onChange({ minPrice: preset.minPrice, maxPrice: preset.maxPrice })
              }
            >
              {preset.label}
            </Button>
          );
        })}
      </div>

      {validationMessage && (
        <p className="text-xs font-medium text-destructive" role="alert">
          {validationMessage}
        </p>
      )}
    </div>
  );
}

