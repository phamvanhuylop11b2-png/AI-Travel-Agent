import {
  ChevronDown,
  ClipboardList,
  KeyRound,
  LogOut,
  ShieldCheck,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { AuthUser } from "@/api/authApi";
import { Badge } from "@/components/ui/Badge";
import { ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";
import { getUserInitials } from "@/utils/validateAuthForm";

interface UserMenuProps {
  user: AuthUser;
}

export function UserMenu({ user }: UserMenuProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isAdmin = user.role === "ADMIN";
  const initials = getUserInitials(user.fullName);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setOpen(false);
    const result = await logout();
    setLoggingOut(false);
    if (result.ok) {
      navigate(ROUTES.HOME, { replace: true });
    }
  };

  return (
    <div ref={containerRef} className="relative" data-testid="navbar-user-menu">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Mở menu tài khoản"
        className="user-menu-trigger"
        data-testid="user-menu-trigger"
      >
        <span className="user-avatar user-avatar-sm" aria-hidden="true">
          {initials}
        </span>
        <span className="max-w-[5.5rem] truncate lg:max-w-[9.5rem]">
          {user.fullName}
        </span>
        {isAdmin && (
          <Badge
            variant="default"
            className="shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px]"
          >
            Quản trị
          </Badge>
        )}
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div
          role="menu"
          className="user-menu-dropdown"
          data-testid="user-menu-dropdown"
        >
          <div className="border-b border-border px-3 py-2">
            <div className="truncate text-sm font-semibold text-foreground">
              {user.fullName}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {user.email}
            </div>
          </div>

          <div className="flex flex-col gap-0.5 py-1">
            {isAdmin && (
              <Link
                to={ROUTES.ADMIN}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="user-menu-item"
              >
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>Trang quản trị</span>
              </Link>
            )}

            <Link
              to={ROUTES.PROFILE}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="user-menu-item"
            >
              <User className="h-4 w-4 text-primary" />
              <span>Thông tin cá nhân</span>
            </Link>

            {!isAdmin && (
              <Link
                to={ROUTES.MY_BOOKINGS}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="user-menu-item"
              >
                <ClipboardList className="h-4 w-4 text-primary" />
                <span>Đơn đặt của tôi</span>
              </Link>
            )}

            <Link
              to={`${ROUTES.PROFILE}#change-password`}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="user-menu-item"
            >
              <KeyRound className="h-4 w-4 text-primary" />
              <span>Đổi mật khẩu</span>
            </Link>
          </div>

          <div className="border-t border-border pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              disabled={loggingOut}
              className="user-menu-item user-menu-item-danger"
              data-testid="user-menu-logout"
            >
              <LogOut className="h-4 w-4" />
              <span>{loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

