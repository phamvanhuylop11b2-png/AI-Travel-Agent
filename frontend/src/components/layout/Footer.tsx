import { Link } from "react-router-dom";
import { BrandLogo } from "@/components/common/BrandLogo";
import { ROUTES } from "@/constants/appConfig";

export function Footer() {
  return (
    <footer className="app-footer">
      <div className="app-container flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="flex flex-col gap-1.5">
          <Link to={ROUTES.HOME} className="w-fit">
            <BrandLogo compact />
          </Link>
          <p className="max-w-xl text-balance text-xs leading-relaxed text-muted-foreground sm:text-sm">
            Hệ thống tư vấn và đặt dịch vụ du lịch Thái Nguyên &amp; Hồ Núi Cốc
            ứng dụng{" "}
            <span className="whitespace-nowrap">AI Agent.</span>
          </p>
        </div>

        <nav
          className="footer-nav-safe flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-muted-foreground"
          aria-label="Liên kết chân trang"
        >
          <Link to={ROUTES.HOME} className="transition-colors hover:text-primary">
            Trang chủ
          </Link>
          <Link to={ROUTES.HOTELS} className="transition-colors hover:text-primary">
            Khách sạn
          </Link>
          <Link to={ROUTES.TOURS} className="transition-colors hover:text-primary">
            Tour du lịch
          </Link>
          <Link to={ROUTES.SERVICES} className="transition-colors hover:text-primary">
            Tất cả dịch vụ
          </Link>
        </nav>
      </div>
    </footer>
  );
}
