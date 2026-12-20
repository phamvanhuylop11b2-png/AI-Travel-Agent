import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "@/api/serviceApi";
import { Button } from "@/components/ui/Button";

interface PaginationBarProps {
  meta: PaginationMeta;
  onPageChange: (nextPage: number) => void;
}

export function PaginationBar({ meta, onPageChange }: PaginationBarProps) {
  if (meta.totalPages <= 1) return null;

  const pages = Array.from({ length: meta.totalPages }, (_, i) => i + 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
      <p className="text-sm text-muted-foreground">
        Trang <strong className="text-foreground">{meta.page}</strong> /{" "}
        {meta.totalPages} ({meta.total} dịch vụ)
      </p>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Trang trước</span>
        </Button>

        {pages.map((pageNumber) => (
          <Button
            key={pageNumber}
            type="button"
            size="sm"
            variant={pageNumber === meta.page ? "default" : "outline"}
            onClick={() => onPageChange(pageNumber)}
          >
            {pageNumber}
          </Button>
        ))}

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPageChange(meta.page + 1)}
        >
          <span>Trang sau</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

