import { Building2, Compass, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { TravelBotIcon } from "@/components/chat/TravelBotIcon";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { cn } from "@/utils/classNames";

const GREETING_DISMISSED_KEY = "travel_ai_chat_greeting_dismissed";

function readGreetingDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(GREETING_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Vỏ khung chat AI Agent nổi ở góc phải dưới theo phong cách Purple-Pink Gradient.
 * Tự ẩn khi MobileNavDrawer đang mở để không che nội dung hoặc nút CTA.
 */
export function ChatWidgetShell() {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [hiddenByMobileMenu, setHiddenByMobileMenu] = useState(false);
  const [greetingDismissed, setGreetingDismissed] = useState<boolean>(
    readGreetingDismissed
  );
  const fabButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const isAuthRoute =
    location.pathname === ROUTES.LOGIN || location.pathname === ROUTES.REGISTER;

  const restoreFocusToTrigger = useCallback(() => {
    window.requestAnimationFrame(() => {
      const fab = fabButtonRef.current;
      if (fab && fab.offsetParent !== null) {
        fab.focus();
        return;
      }
      if (openerRef.current && openerRef.current.isConnected) {
        openerRef.current.focus();
      }
    });
  }, []);

  const closeChat = useCallback(() => {
    setIsOpen(false);
    restoreFocusToTrigger();
  }, [restoreFocusToTrigger]);

  useEffect(() => {
    const onOpenChat = () => {
      if (document.activeElement instanceof HTMLElement) {
        openerRef.current = document.activeElement;
      }
      setIsOpen(true);
      setGreetingDismissed(true);
      try {
        window.sessionStorage.setItem(GREETING_DISMISSED_KEY, "1");
      } catch {
        // Bỏ qua khi trình duyệt chặn sessionStorage
      }
    };

    const onMobileMenuToggle = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      const menuOpen = Boolean(detail?.open);
      setHiddenByMobileMenu(menuOpen);
      if (menuOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener("travel-ai:open-chat", onOpenChat);
    window.addEventListener("travel-ai:mobile-menu-toggle", onMobileMenuToggle);
    return () => {
      window.removeEventListener("travel-ai:open-chat", onOpenChat);
      window.removeEventListener(
        "travel-ai:mobile-menu-toggle",
        onMobileMenuToggle
      );
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeChat();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, closeChat]);

  const dismissGreeting = () => {
    setGreetingDismissed(true);
    try {
      window.sessionStorage.setItem(GREETING_DISMISSED_KEY, "1");
    } catch {
      // Bỏ qua
    }
  };

  if (hiddenByMobileMenu || isAuthRoute) {
    return null;
  }

  return (
    <div className={cn("chat-fab-wrap", isOpen && "chat-fab-open")}>
      {isOpen && (
        <section
          id="ai-chat-dialog"
          role="dialog"
          aria-modal="false"
          className="chat-shell-dialog"
          aria-label="Khung chat Trợ lý AI Du lịch"
        >
          <div className="chat-shell-header">
            <div className="flex items-center gap-2">
              <TravelBotIcon className="h-6 w-6" />
              <span className="text-sm font-semibold">Trợ lý AI Du lịch</span>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={closeChat}
              aria-label="Đóng khung chat"
              className="chat-close-button"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="chat-shell-body">
            <div className="user-avatar h-12 w-12">
              <TravelBotIcon className="h-7 w-7" />
            </div>
            <Badge variant="secondary">Sắp ra mắt</Badge>
            <p className="text-sm font-semibold text-foreground">
              Trợ lý du lịch AI Thái Nguyên
            </p>
            <div className="chat-bubble-assistant text-left text-xs leading-relaxed">
              Trợ lý AI đang được hoàn thiện. Bạn có thể khám phá khách sạn và
              tour du lịch trong thời gian chờ.
            </div>
            <div className="mt-1 grid w-full grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="sm"
                asChild
                onClick={() => setIsOpen(false)}
              >
                <Link to={ROUTES.HOTELS}>
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Xem khách sạn</span>
                </Link>
              </Button>
              <Button
                variant="default"
                size="sm"
                asChild
                onClick={() => setIsOpen(false)}
              >
                <Link to={ROUTES.TOURS}>
                  <Compass className="h-3.5 w-3.5" />
                  <span>Khám phá tour</span>
                </Link>
              </Button>
            </div>
          </div>

          <div className="chat-shell-footer">
            <input
              type="text"
              disabled
              placeholder="Sắp có — Chưa kết nối AI"
              aria-label="Ô nhập tin nhắn (sắp có)"
              className="form-field h-10 flex-1 rounded-full"
            />
            <button
              type="button"
              disabled
              aria-label="Gửi tin nhắn (sắp có)"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-soft text-primary cursor-not-allowed opacity-60"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {!isOpen && !greetingDismissed && location.pathname === ROUTES.HOME && (
        <div className="chat-greeting-bubble" data-testid="chat-greeting-bubble">
          <span>Xin chào! Bạn muốn khám phá Thái Nguyên?</span>
          <button
            type="button"
            onClick={dismissGreeting}
            aria-label="Ẩn lời chào trợ lý AI"
            className="chat-greeting-dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <button
        ref={fabButtonRef}
        type="button"
        onClick={() => {
          if (isOpen) {
            closeChat();
          } else {
            openerRef.current = fabButtonRef.current;
            setIsOpen(true);
          }
        }}
        className="chat-fab-button"
        aria-expanded={isOpen}
        aria-controls="ai-chat-dialog"
        aria-label={
          isOpen
            ? "Thu gọn khung chat trợ lý AI"
            : "Mở khung chat trợ lý AI"
        }
      >
        {isOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <TravelBotIcon className="h-7 w-7" />
        )}
      </button>
    </div>
  );
}
