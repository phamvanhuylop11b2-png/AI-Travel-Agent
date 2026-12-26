import { Home, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ErrorState, LoadingSpinner } from "@/components/common/StateFeedback";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";

interface AdminRouteProps {
  children: ReactNode;
}

export function AdminRoute({ children }: AdminRouteProps) {
  const {
    user,
    isAuthenticated,
    initializing,
    sessionNotice,
    authNetworkError,
    retryAuthCheck,
  } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <LoadingSpinner label="Đang kiểm tra quyền truy cập..." />;
  }

  if (authNetworkError) {
    return (
      <div data-testid="auth-network-error-state">
        <ErrorState message={authNetworkError} onRetry={retryAuthCheck} />
      </div>
    );
  }

  if (!isAuthenticated) {
    const requestedPath = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={ROUTES.LOGIN}
        replace
        state={{
          from: requestedPath,
          ...(sessionNotice ? { notice: sessionNotice, noticeTone: "warning" } : {}),
        }}
      />
    );
  }

  if (user?.role !== "ADMIN") {
    return (
      <div
        className="surface-card mx-auto flex max-w-lg flex-col items-center justify-center gap-3 px-6 py-12 text-center"
        role="alert"
        data-testid="admin-forbidden-page"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive-soft text-destructive">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <Badge variant="destructive">403 — Không có quyền truy cập</Badge>
        <h1 className="text-xl font-bold text-foreground">
          Khu vực dành riêng cho Quản trị viên
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Tài khoản hiện tại của bạn có vai trò khách hàng (CUSTOMER) nên không
          được phép truy cập trang quản trị hệ thống.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button asChild size="lg">
            <Link to={ROUTES.HOME}>
              <Home className="h-4 w-4" />
              <span>Quay về trang chủ</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link to={ROUTES.MY_BOOKINGS}>Xem đơn đặt của tôi</Link>
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

