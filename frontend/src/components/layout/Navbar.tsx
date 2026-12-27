import {
  AlertCircle,
  Menu,
  RefreshCw,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { TravelBotIcon } from "@/components/chat/TravelBotIcon";
import { BrandLogo } from "@/components/common/BrandLogo";
import { MobileNavDrawer } from "@/components/layout/MobileNavDrawer";
import { UserMenu } from "@/components/layout/UserMenu";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/utils/classNames";

const NAV_ITEMS = [
  { to: ROUTES.HOME, label: "Trang chủ", end: true },
  { to: ROUTES.HOTELS, label: "Khách sạn", end: false },
  { to: ROUTES.TOURS, label: "Tour du lịch", end: false },
  { to: ROUTES.SERVICES, label: "Dịch vụ", end: true },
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
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const isAuthRoute =
    location.pathname === ROUTES.LOGIN || location.pathname === ROUTES.REGISTER;

  // Phát sự kiện để ChatWidget tự ẩn và UserMenu tự đóng khi drawer mobile/tablet đang mở
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("travel-ai:mobile-menu-toggle", {
        detail: { open: mobileMenuOpen },
      })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("travel-ai:mobile-menu-toggle", {
          detail: { open: false },
        })
      );
    };
  }, [mobileMenuOpen]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setMobileMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        menuButtonRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeMenu(true);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen, closeMenu]);

  const handleMobileLogout = async () => {
    closeMenu();
    const result = await logout();
    if (result.ok) {
      navigate(ROUTES.HOME, { replace: true });
    }
  };

  return (
    <header className="app-header-wrap">
      <div className="app-header-pill">
        <div className="app-header-inner">
          <Link
            to={ROUTES.HOME}
            onClick={() => closeMenu(false)}
            className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandLogo compact />
          </Link>

          {/* Thanh điều hướng đầy đủ chỉ hiện từ Desktop >= 1024px để Tablet 768px luôn thoáng */}
          <nav
            className="hidden items-center gap-1 lg:flex"
            aria-label="Điều hướng chính"
          >
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn("nav-link-item", isActive && "nav-link-item-active")
                }
              >
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Cụm tài khoản & nút Menu:
              - Mobile (< 768px): chỉ hiện Hamburger
              - Tablet (768px–1023px): hiện Avatar gọn khi đã đăng nhập + Hamburger
              - Desktop (>= 1024px): hiện đầy đủ cụm đăng nhập/tài khoản, ẩn Hamburger */}
          <div className="flex items-center gap-2">
            <div
              className={cn(
                "items-center gap-2",
                user ? "hidden md:flex" : "hidden lg:flex"
              )}
              data-testid="navbar-auth-area"
            >
              {initializing ? (
                <div
                  className="skeleton-pulse h-10 w-36 rounded-full"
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
                  <Button
                    variant="secondary"
                    size="lg"
                    asChild
                    className="h-[46px] px-5 text-[15px]"
                  >
                    <Link to={ROUTES.LOGIN} data-testid="navbar-login-link">
                      Đăng nhập
                    </Link>
                  </Button>
                  <Button
                    variant="default"
                    size="lg"
                    asChild
                    className="h-[46px] px-5 text-[15px]"
                  >
                    <Link
                      to={ROUTES.REGISTER}
                      data-testid="navbar-register-link"
                    >
                      Đăng ký
                    </Link>
                  </Button>
                </>
              )}
            </div>

            {!isAuthRoute && (
              <button
                type="button"
                onClick={() => {
                  closeMenu(false);
                  window.dispatchEvent(new CustomEvent("travel-ai:open-chat"));
                }}
                aria-label="Mở khung chat trợ lý AI"
                data-testid="header-ai-chat-trigger"
                className="header-ai-compact-btn"
              >
                <TravelBotIcon className="h-5 w-5" />
              </button>
            )}

            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={
                mobileMenuOpen
                  ? "Đóng menu điều hướng"
                  : "Mở menu điều hướng"
              }
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-purple-border bg-card text-primary hover:bg-purple-soft cursor-pointer lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <MobileNavDrawer
            user={user}
            initializing={initializing}
            authNetworkError={authNetworkError}
            onClose={() => closeMenu(false)}
            onRetryAuth={retryAuthCheck}
            onLogout={() => void handleMobileLogout()}
          />
        )}

        {logoutError && (
          <div
            className="rounded-b-[22px] border-t border-destructive-border bg-destructive-soft"
            role="alert"
            data-testid="navbar-logout-error"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-2 text-xs font-medium text-destructive-strong sm:text-sm">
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
      </div>
    </header>
  );
}
