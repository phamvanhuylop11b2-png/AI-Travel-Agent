import { Bot, MessageCircle, Send, X } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";

/**
 * Vỏ khung chat AI Agent nổi ở góc phải dưới (phạm vi Giai đoạn 5: chưa kết nối AI).
 */
export function ChatWidgetShell() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="chat-fab-wrap">
      {isOpen && (
        <section
          className="chat-shell-dialog"
          aria-label="Khung chat Trợ lý AI Du lịch"
        >
          <div className="chat-shell-header">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5" />
              <span className="text-sm font-semibold">Trợ lý AI Du lịch</span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng khung chat"
              className="rounded-md p-1 hover:bg-white/15 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="chat-shell-body">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Bot className="h-6 w-6" />
            </div>
            <Badge variant="secondary">Sắp có</Badge>
            <p className="text-sm font-semibold text-foreground">
              Khung chat AI Agent tư vấn du lịch
            </p>
            <p className="text-xs text-muted-foreground">
              Tính năng hỏi đáp tự nhiên và đặt dịch vụ trực tiếp trong khung
              chat sẽ được kết nối ở giai đoạn tiếp theo.
            </p>
          </div>

          <div className="chat-shell-footer">
            <input
              type="text"
              disabled
              placeholder="Sắp có — Chưa kết nối AI"
              aria-label="Ô nhập tin nhắn (sắp có)"
              className="form-field h-9 flex-1 cursor-not-allowed opacity-60"
            />
            <button
              type="button"
              disabled
              aria-label="Gửi tin nhắn (sắp có)"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-secondary text-muted-foreground cursor-not-allowed opacity-60"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="chat-fab-button"
        aria-expanded={isOpen}
        aria-label="Mở khung chat AI tư vấn"
      >
        {isOpen ? (
          <X className="h-5 w-5" />
        ) : (
          <MessageCircle className="h-5 w-5" />
        )}
        <span>Trợ lý AI</span>
      </button>
    </div>
  );
}

