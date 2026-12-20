import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";

export function AdminDashboardPage() {
  return (
    <div className="admin-section">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Quản trị Dịch vụ & Tồn chỗ (UI-07)
            </CardTitle>
            <Badge variant="outline">Yêu cầu quyền ADMIN</Badge>
          </div>
          <CardDescription>
            Khu vực quản lý danh mục tour/khách sạn, phương án đặt và điều chỉnh
            sức chứa theo ngày.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Giao diện quản trị khung đã sẵn sàng để kết nối bộ API{" "}
          <code>/api/v1/admin/*</code> ở giai đoạn tiếp theo.
        </CardContent>
      </Card>
    </div>
  );
}

