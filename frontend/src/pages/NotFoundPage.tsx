import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ROUTES } from "@/constants/appConfig";

export function NotFoundPage() {
  return (
    <Card className="mx-auto max-w-md text-center">
      <CardHeader>
        <CardTitle>404 — Không tìm thấy trang</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-4">
        <p className="text-sm text-muted-foreground">
          Đường dẫn bạn truy cập không tồn tại trong hệ thống.
        </p>
        <Button asChild>
          <Link to={ROUTES.HOME}>Quay về trang chủ</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

