import { Building2, Compass, Home, Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { APP_NAME, ROUTES } from "@/constants/appConfig";
import { cn } from "@/utils/classNames";

const NAV_ITEMS = [
  { to: ROUTES.HOME, label: "Trang chủ", icon: Home, end: true },
  { to: ROUTES.HOTELS, label: "Khách sạn", icon: Building2, end: false },
  { to: ROUTES.TOURS, label: "Tour", icon: Compass, end: false },
];

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="app-header">
      <div className="app-container flex h-16 items-center justify-between gap-4">
        <Link
          to={ROUTES.HOME}
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2 text-lg font-bold text-primary"
        >
          <Compass className="h-6 w-6" />
          <span>{APP_NAME}</span>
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

        {/* Nút thu gọn menu trên điện thoại */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu"}
          aria-expanded={mobileMenuOpen}
          className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-border text-foreground hover:bg-muted md:hidden cursor-pointer"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <nav
          className="mobile-nav-drawer flex flex-col gap-1 md:hidden"
          aria-label="Điều hướng di động"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn("nav-link-item w-full", isActive && "nav-link-item-active")
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
