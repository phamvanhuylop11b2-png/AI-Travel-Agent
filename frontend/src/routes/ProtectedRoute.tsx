import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ErrorState, LoadingSpinner } from "@/components/common/StateFeedback";
import { ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";

interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const {
    isAuthenticated,
    initializing,
    sessionNotice,
    authNetworkError,
    retryAuthCheck,
  } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <LoadingSpinner label="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (authNetworkError) {
    return (
      <div data-testid="auth-network-error-state">
        <ErrorState message={authNetworkError} onRetry={retryAuthCheck} />
      </div>
    );
  }

  if (!isAuthenticated) {
    const requestedPath = `${location.pathname}${location.search}${location.hash}`;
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

  return <>{children}</>;
}

