import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { useAuth } from "@/hooks/useAuth";

export function AdminDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="admin-section" data-testid="admin-dashboard-page">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <span>Quản trị Dịch vụ & Tồn chỗ (UI-07)</span>
            </CardTitle>
            <Badge variant="secondary">Quản trị (ADMIN)</Badge>
          </div>
          <CardDescription>
            Khu vực quản lý danh mục tour/khách sạn, phương án đặt và điều chỉnh
            sức chứa theo ngày.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          {user && (
            <div className="rounded-md border border-border bg-muted px-3.5 py-2.5 text-foreground">
              Đang đăng nhập quản trị:{" "}
              <strong className="font-semibold">{user.fullName}</strong> (
              {user.email})
            </div>
          )}
          <p>
            Giao diện quản trị khung đã được bảo vệ bằng quyền{" "}
            <code>ADMIN</code> và sẵn sàng để kết nối bộ API{" "}
            <code>/api/v1/admin/*</code> ở giai đoạn tiếp theo.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
