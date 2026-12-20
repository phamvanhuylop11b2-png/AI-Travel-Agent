import { Bot } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";

export function AiChatPage() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            Trợ lý AI Tư vấn & Đặt dịch vụ (UI-05 / UI-06)
          </CardTitle>
          <Badge variant="secondary">Sẵn sàng tích hợp AI Agent</Badge>
        </div>
        <CardDescription>
          Khung chat tương tác cho phép hỏi đáp tự nhiên, tra cứu tồn chỗ thực
          tế và bấm nút Đặt ngay trong chat.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="chat-panel">
          <div className="chat-messages">
            <div className="chat-bubble-assistant text-sm">
              Xin chào! Khung giao diện AI Agent đã được khởi tạo theo chuẩn CSS
              tách biệt trong <code>src/styles/chat.css</code>. Chức năng hội
              thoại và Function Calling sẽ được kết nối với Backend ở giai đoạn
              tích hợp AI.
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

