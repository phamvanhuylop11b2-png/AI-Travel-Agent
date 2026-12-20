import { AlertCircle, Loader2, RefreshCw, SearchX } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function LoadingSpinner({ label = "Đang tải dữ liệu..." }: { label?: string }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 py-14 text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-7 w-7 animate-spin text-primary" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ServiceGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="service-grid" aria-label="Đang tải danh sách dịch vụ">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="surface-card overflow-hidden">
          <div className="skeleton-pulse aspect-[16/10] w-full" />
          <div className="flex flex-col gap-3 p-4">
            <div className="skeleton-pulse h-4 w-24 rounded" />
            <div className="skeleton-pulse h-5 w-4/5 rounded" />
            <div className="skeleton-pulse h-4 w-3/5 rounded" />
            <div className="skeleton-pulse mt-2 h-5 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div
      className="surface-card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"
      role="alert"
    >
      <AlertCircle className="h-10 w-10 text-destructive" />
      <h3 className="text-base font-semibold text-foreground">
        Không thể tải dữ liệu
      </h3>
      <p className="max-w-md text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <Button type="button" variant="outline" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          <span>Thử lại</span>
        </Button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title = "Không tìm thấy dịch vụ phù hợp",
  description = "Hãy thử thay đổi từ khóa tìm kiếm, khu vực hoặc khoảng giá lọc.",
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="surface-card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <SearchX className="h-10 w-10 text-muted-foreground" />
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      {actionLabel && onAction && (
        <Button type="button" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

