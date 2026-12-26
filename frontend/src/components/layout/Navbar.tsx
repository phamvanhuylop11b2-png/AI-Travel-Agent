import {
  AlertCircle,
  Building2,
  Compass,
  Home,
  Menu,
  RefreshCw,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { MobileNavDrawer } from "@/components/layout/MobileNavDrawer";
import { UserMenu } from "@/components/layout/UserMenu";
import { Button } from "@/components/ui/Button";
import { APP_NAME, ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/utils/classNames";

const NAV_ITEMS = [
  { to: ROUTES.HOME, label: "Trang chủ", icon: Home, end: true },
  { to: ROUTES.HOTELS, label: "Khách sạn", icon: Building2, end: false },
  { to: ROUTES.TOURS, label: "Tour", icon: Compass, end: false },
];

export function Navbar() {
  const {
    user,
    initializing,
    authNetworkError,
    logoutError,
    clearLogoutError,
    retryAuthCheck,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => setMobileMenuOpen(false);

  const handleMobileLogout = async () => {
    closeMenu();
    const result = await logout();
    if (result.ok) {
      navigate(ROUTES.HOME, { replace: true });
    }
  };

  return (
    <header className="app-header">
      <div className="app-container flex h-16 items-center justify-between gap-2 lg:gap-3">
        <Link
          to={ROUTES.HOME}
          onClick={closeMenu}
          className="flex shrink-0 items-center gap-1.5 text-base font-bold text-primary lg:gap-2 lg:text-lg"
        >
          <Compass className="h-6 w-6 shrink-0" />
          <span className="truncate">{APP_NAME}</span>
        </Link>

        {/* Thanh điều hướng máy tính & máy tính bảng */}
        <nav
          className="hidden items-center gap-1 md:flex"
          aria-label="Điều hướng chính"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn("nav-link-item", isActive && "nav-link-item-active")
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Cụm tài khoản bên phải (Desktop) */}
        <div
          className="hidden items-center gap-2 md:flex"
          data-testid="navbar-auth-area"
        >
          {initializing ? (
            <div
              className="skeleton-pulse h-9 w-36 rounded-full"
              aria-hidden="true"
              data-testid="navbar-auth-skeleton"
            />
          ) : authNetworkError ? (
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={retryAuthCheck}
              data-testid="navbar-auth-retry"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Mất kết nối · Thử lại</span>
            </Button>
          ) : user ? (
            <UserMenu user={user} />
          ) : (
            <>
              <Button variant="outline" size="default" asChild>
                <Link to={ROUTES.LOGIN} data-testid="navbar-login-link">
                  Đăng nhập
                </Link>
              </Button>
              <Button variant="default" size="default" asChild>
                <Link to={ROUTES.REGISTER} data-testid="navbar-register-link">
                  Đăng ký
                </Link>
              </Button>
            </>
          )}
        </div>

        {/* Nút thu gọn menu trên điện thoại */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu"}
          aria-expanded={mobileMenuOpen}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border text-foreground hover:bg-muted md:hidden cursor-pointer"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <MobileNavDrawer
          user={user}
          initializing={initializing}
          authNetworkError={authNetworkError}
          onClose={closeMenu}
          onRetryAuth={retryAuthCheck}
          onLogout={() => void handleMobileLogout()}
        />
      )}

      {logoutError && (
        <div
          className="border-t border-destructive-border bg-destructive-soft"
          role="alert"
          data-testid="navbar-logout-error"
        >
          <div className="app-container flex items-center justify-between gap-3 py-2 text-xs font-medium text-destructive-strong sm:text-sm">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{logoutError}</span>
            </div>
            <button
              type="button"
              onClick={clearLogoutError}
              aria-label="Đóng thông báo lỗi đăng xuất"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded hover:bg-card cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
