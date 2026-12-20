import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { APP_NAME, ROUTES } from "@/constants/appConfig";

export function Footer() {
  return (
    <footer className="app-footer">
      <div className="app-container flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <Compass className="h-5 w-5" />
            <span>{APP_NAME}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Hệ thống tư vấn và đặt dịch vụ du lịch Thái Nguyên & Hồ Núi Cốc ứng
            dụng AI Agent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-muted-foreground">
          <Link to={ROUTES.HOME} className="hover:text-primary">
            Trang chủ
          </Link>
          <Link to={ROUTES.HOTELS} className="hover:text-primary">
            Khách sạn
          </Link>
          <Link to={ROUTES.TOURS} className="hover:text-primary">
            Tour du lịch
          </Link>
          <Link to={ROUTES.SERVICES} className="hover:text-primary">
            Tất cả dịch vụ
          </Link>
        </div>
      </div>
    </footer>
  );
}

