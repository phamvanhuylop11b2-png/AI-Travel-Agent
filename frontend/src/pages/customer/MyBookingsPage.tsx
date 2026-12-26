import { ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchMyBookings,
  type BookingDetail,
  type MyBookingsMeta,
} from "@/api/bookingApi";
import { getErrorMessage, isRequestCanceled } from "@/api/httpClient";
import type { ServiceType } from "@/api/serviceApi";
import { MyBookingCard } from "@/components/account/MyBookingCard";
import {
  EmptyState,
  ErrorState,
  LoadingSpinner,
} from "@/components/common/StateFeedback";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";

type StatusFilter = "ALL" | "CONFIRMED" | "CANCELLED";
type TypeFilter = "ALL" | ServiceType;

const PAGE_LIMIT = 5;

export function MyBookingsPage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [page, setPage] = useState<number>(1);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const [items, setItems] = useState<BookingDetail[]>([]);
  const [meta, setMeta] = useState<MyBookingsMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const handleRetry = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchMyBookings(
      {
        page,
        limit: PAGE_LIMIT,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        type: typeFilter === "ALL" ? undefined : typeFilter,
      },
      controller.signal
    )
      .then((res) => {
        setItems(res.items);
        setMeta(res.meta);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        setItems([]);
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [page, statusFilter, typeFilter, reloadKey]);

  const handleStatusChange = (next: StatusFilter) => {
    setStatusFilter(next);
    setPage(1);
  };

  const handleTypeChange = (next: TypeFilter) => {
    setTypeFilter(next);
    setPage(1);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <ClipboardList className="h-6 w-6 text-primary" />
            <span>Đơn đặt của tôi</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Danh sách các đơn đặt phòng khách sạn và tour đã tạo khi đăng nhập
            bằng tài khoản này.
          </p>
        </div>
        {!loading && !error && (
          <span className="text-sm font-medium text-muted-foreground">
            Tổng cộng: {meta.total} đơn
          </span>
        )}
      </div>

      {/* Bộ lọc trạng thái & loại dịch vụ */}
      <section
        className="surface-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2"
        aria-label="Lọc danh sách đơn đặt"
      >
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="my-bookings-status-filter"
            className="text-xs font-semibold text-muted-foreground"
          >
            Trạng thái đơn
          </label>
          <select
            id="my-bookings-status-filter"
            value={statusFilter}
            onChange={(e) => handleStatusChange(e.target.value as StatusFilter)}
            className="form-field"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="CONFIRMED">Đã xác nhận (CONFIRMED)</option>
            <option value="CANCELLED">Đã hủy (CANCELLED)</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="my-bookings-type-filter"
            className="text-xs font-semibold text-muted-foreground"
          >
            Loại dịch vụ
          </label>
          <select
            id="my-bookings-type-filter"
            value={typeFilter}
            onChange={(e) => handleTypeChange(e.target.value as TypeFilter)}
            className="form-field"
          >
            <option value="ALL">Tất cả dịch vụ</option>
            <option value="HOTEL">Khách sạn (HOTEL)</option>
            <option value="TOUR">Tour du lịch (TOUR)</option>
          </select>
        </div>
      </section>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách đơn đặt của bạn..." />
      ) : error ? (
        <ErrorState message={error} onRetry={handleRetry} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Chưa có đơn đặt dịch vụ phù hợp"
          description={
            statusFilter !== "ALL" || typeFilter !== "ALL"
              ? "Không tìm thấy đơn đặt nào khớp bộ lọc đang chọn."
              : "Bạn chưa tạo đơn đặt phòng hoặc đặt tour nào bằng tài khoản này."
          }
          actionLabel={
            statusFilter !== "ALL" || typeFilter !== "ALL"
              ? "Xóa bộ lọc"
              : "Khám phá khách sạn & tour"
          }
          onAction={() => {
            if (statusFilter !== "ALL" || typeFilter !== "ALL") {
              setStatusFilter("ALL");
              setTypeFilter("ALL");
              setPage(1);
            } else {
              navigate(ROUTES.HOTELS);
            }
          }}
        />
      ) : (
        <>
          <div className="flex flex-col gap-4" data-testid="my-bookings-list">
            {items.map((booking) => (
              <MyBookingCard key={booking.id} booking={booking} />
            ))}
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Trang trước</span>
              </Button>
              <span className="text-sm text-muted-foreground">
                Trang {meta.page} / {meta.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={page >= meta.totalPages}
                onClick={() =>
                  setPage((prev) => Math.min(meta.totalPages, prev + 1))
                }
              >
                <span>Trang sau</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

