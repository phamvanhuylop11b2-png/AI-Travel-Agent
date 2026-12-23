import { Check, ExternalLink, Tag } from "lucide-react";
import type { ServiceOption, ServiceType } from "@/api/serviceApi";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/classNames";
import {
  formatCurrencyVnd,
  formatPriceUnitLabel,
} from "@/utils/formatCurrency";

interface ServiceOptionListProps {
  serviceType: ServiceType;
  options: ServiceOption[];
  selectedOptionId?: string;
  onSelectOption?: (optionId: string) => void;
}

function getPriceStatusBadge(status: ServiceOption["priceStatus"]) {
  if (status === "VERIFIED") {
    return <Badge variant="success">Giá đã xác minh</Badge>;
  }
  if (status === "REFERENCE") {
    return <Badge variant="secondary">Giá tham khảo</Badge>;
  }
  return <Badge variant="warning">Giá chưa xác minh</Badge>;
}

export function ServiceOptionList({
  serviceType,
  options,
  selectedOptionId,
  onSelectOption,
}: ServiceOptionListProps) {
  const isHotel = serviceType === "HOTEL";
  const heading = isHotel ? "Danh sách loại phòng" : "Danh sách suất tour";

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Tag className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-bold text-foreground">{heading}</h2>
      </div>

      {options.length === 0 ? (
        <div className="surface-card p-6 text-sm text-muted-foreground">
          Hiện chưa có phương án đặt nào đang mở cho dịch vụ này.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {options.map((opt) => {
            const isSelected = Boolean(onSelectOption && selectedOptionId === opt.id);
            return (
              <div
                key={opt.id}
                className={cn(
                  "surface-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center",
                  isSelected && "option-card-selected"
                )}
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-foreground">
                      {opt.name}
                    </h3>
                    {getPriceStatusBadge(opt.priceStatus)}
                    {!isHotel && opt.minGuests > 1 && (
                      <Badge variant="outline">Từ {opt.minGuests} khách</Badge>
                    )}
                    {!isHotel && opt.maxGuests !== null && (
                      <Badge variant="outline">Tối đa {opt.maxGuests} khách</Badge>
                    )}
                  </div>

                  {opt.priceNote && (
                    <p className="text-sm text-muted-foreground">
                      {opt.priceNote}
                    </p>
                  )}

                  {opt.sourceUrl && (
                    <a
                      href={opt.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <span>Nguồn đối chiếu giá</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                <div className="flex shrink-0 flex-col gap-2 sm:items-end sm:text-right">
                  {opt.unitPriceVnd !== null ? (
                    <div>
                      <div className="text-lg font-bold text-primary">
                        {formatCurrencyVnd(opt.unitPriceVnd)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatPriceUnitLabel(opt.priceUnit)}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm font-semibold text-amber-700">
                      Liên hệ trực tiếp để nhận báo giá
                    </div>
                  )}

                  {onSelectOption && (
                    <Button
                      type="button"
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      onClick={() => onSelectOption(opt.id)}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                      <span>
                        {isHotel
                          ? isSelected
                            ? "Đang chọn phòng này"
                            : "Chọn loại phòng"
                          : isSelected
                            ? "Đang đặt suất này"
                            : "Đặt tour"}
                      </span>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
