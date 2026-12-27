import {
  Building2,
  ClipboardList,
  Compass,
  Grid2x2,
  Home,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import type { AuthUser } from "@/api/authApi";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { cn } from "@/utils/classNames";
import { getUserInitials } from "@/utils/validateAuthForm";

const NAV_ITEMS = [
  { to: ROUTES.HOME, label: "Trang chủ", icon: Home, end: true },
  { to: ROUTES.HOTELS, label: "Khách sạn", icon: Building2, end: false },
  { to: ROUTES.TOURS, label: "Tour du lịch", icon: Compass, end: false },
  { to: ROUTES.SERVICES, label: "Dịch vụ", icon: Grid2x2, end: true },
];

interface MobileNavDrawerProps {
  user: AuthUser | null;
  initializing: boolean;
  authNetworkError: string | null;
  onClose: () => void;
  onRetryAuth: () => void;
  onLogout: () => void;
}

export function MobileNavDrawer({
  user,
  initializing,
  authNetworkError,
  onClose,
  onRetryAuth,
  onLogout,
}: MobileNavDrawerProps) {
  const isAdmin = user?.role === "ADMIN";
  const showDrawerAdminBadge =
    isAdmin && !user?.fullName.toLowerCase().includes("quản trị");

  return (
    <nav
      id="mobile-navigation-drawer"
      className="mobile-nav-drawer flex flex-col gap-1 lg:hidden"
      aria-label="Điều hướng di động"
      data-testid="mobile-nav-drawer"
    >
      <div className="mobile-nav-section-title">Điều hướng</div>
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onClose}
          className={({ isActive }) =>
            cn("nav-link-item w-full", isActive && "nav-link-item-active")
          }
        >
          <Icon className="h-4 w-4 text-primary" />
          <span>{label}</span>
        </NavLink>
      ))}

      <div className="mobile-nav-divider" />
      <div className="mobile-nav-section-title">Tài khoản</div>

      {initializing ? (
        <div className="skeleton-pulse mx-3 my-2 h-11 rounded-md" />
      ) : authNetworkError ? (
        <div className="px-1 pt-1">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onRetryAuth}
            className="w-full"
            data-testid="mobile-auth-retry"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Mất kết nối · Thử lại</span>
          </Button>
        </div>
      ) : user ? (
        <div className="flex flex-col gap-1" data-testid="mobile-user-section">
          <div className="flex items-center gap-3 px-3 py-2">
            <span className="user-avatar user-avatar-sm" aria-hidden="true">
              {getUserInitials(user.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-foreground">
                  {user.fullName}
                </span>
                {showDrawerAdminBadge && (
                  <Badge
                    variant="secondary"
                    className="shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px]"
                  >
                    Quản trị
                  </Badge>
                )}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {user.email}
              </div>
            </div>
          </div>

          {isAdmin && (
            <NavLink
              to={ROUTES.ADMIN}
              onClick={onClose}
              className={({ isActive }) =>
                cn("nav-link-item w-full", isActive && "nav-link-item-active")
              }
            >
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Trang quản trị</span>
            </NavLink>
          )}

          <NavLink
            to={ROUTES.PROFILE}
            end
            onClick={onClose}
            className={({ isActive }) =>
              cn("nav-link-item w-full", isActive && "nav-link-item-active")
            }
          >
            <User className="h-4 w-4 text-primary" />
            <span>Thông tin cá nhân</span>
          </NavLink>

          {!isAdmin && (
            <NavLink
              to={ROUTES.MY_BOOKINGS}
              onClick={onClose}
              className={({ isActive }) =>
                cn("nav-link-item w-full", isActive && "nav-link-item-active")
              }
            >
              <ClipboardList className="h-4 w-4 text-primary" />
              <span>Đơn đặt của tôi</span>
            </NavLink>
          )}

          <Link
            to={`${ROUTES.PROFILE}#change-password`}
            onClick={onClose}
            className="nav-link-item w-full"
          >
            <KeyRound className="h-4 w-4 text-primary" />
            <span>Đổi mật khẩu</span>
          </Link>

          <button
            type="button"
            onClick={onLogout}
            className="nav-link-item w-full text-destructive hover:bg-destructive-soft hover:text-destructive-strong cursor-pointer"
            data-testid="mobile-logout-button"
          >
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      ) : (
        <div
          className="grid grid-cols-2 gap-2 px-1 pt-1"
          data-testid="mobile-guest-auth-actions"
        >
          <Button variant="secondary" size="lg" asChild className="w-full">
            <Link to={ROUTES.LOGIN} onClick={onClose}>
              <LogIn className="h-4 w-4" />
              <span>Đăng nhập</span>
            </Link>
          </Button>
          <Button variant="default" size="lg" asChild className="w-full">
            <Link to={ROUTES.REGISTER} onClick={onClose}>
              <UserPlus className="h-4 w-4" />
              <span>Đăng ký</span>
            </Link>
          </Button>
        </div>
      )}
    </nav>
  );
}
