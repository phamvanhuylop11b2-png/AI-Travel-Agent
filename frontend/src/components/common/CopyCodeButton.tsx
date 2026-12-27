import { AlertCircle, Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/utils/classNames";

interface CopyCodeButtonProps {
  code: string;
  compact?: boolean;
  className?: string;
}

type CopyStatus = "idle" | "copied" | "error";

async function copyTextSafely(text: string): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Chuyển sang fallback execCommand khi Clipboard API bị từ chối hoặc lỗi
    }
  }

  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.setAttribute("aria-hidden", "true");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const ok =
      typeof document.execCommand === "function" &&
      document.execCommand("copy") === true;
    return Boolean(ok);
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

export function CopyCodeButton({
  code,
  compact = false,
  className,
}: CopyCodeButtonProps) {
  const [status, setStatus] = useState<CopyStatus>("idle");
  const timerRef = useRef<number | null>(null);
  const attemptSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const seq = ++attemptSeqRef.current;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const ok = await copyTextSafely(code);
    if (seq !== attemptSeqRef.current) return;

    setStatus(ok ? "copied" : "error");
    timerRef.current = window.setTimeout(
      () => {
        if (seq === attemptSeqRef.current) {
          setStatus("idle");
        }
        timerRef.current = null;
      },
      ok ? 2000 : 5000
    );
  };

  const ariaLabel =
    status === "copied"
      ? "Đã sao chép mã đơn"
      : status === "error"
        ? "Không thể sao chép tự động mã đơn"
        : "Sao chép mã đơn";

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={ariaLabel}
        data-testid="copy-booking-code"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border border-purple-border bg-purple-bg font-medium text-primary transition-colors hover:bg-purple-soft cursor-pointer shrink-0",
          compact
            ? "min-h-11 px-3 py-1.5 text-xs sm:min-h-8 sm:px-2.5 sm:py-1"
            : "min-h-11 px-3.5 py-2 text-xs sm:min-h-9 sm:px-3 sm:py-1.5",
          status === "copied" &&
            "border-success-border bg-success-soft text-success-foreground",
          status === "error" &&
            "border-destructive-border bg-destructive-soft text-destructive-strong",
          className
        )}
      >
        {status === "copied" ? (
          <>
            <Check className="h-3.5 w-3.5" />
            <span>Đã sao chép</span>
          </>
        ) : status === "error" ? (
          <>
            <AlertCircle className="h-3.5 w-3.5" />
            <span>Sao chép thủ công</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            <span>Sao chép</span>
          </>
        )}
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {status === "copied"
          ? "Đã sao chép mã đơn vào khay nhớ tạm."
          : status === "error"
            ? "Không thể sao chép tự động. Vui lòng sao chép mã đơn thủ công."
            : ""}
      </span>

      {status === "error" && (
        <span
          className="text-xs font-medium text-destructive"
          data-testid="copy-booking-error"
        >
          Không thể sao chép tự động. Vui lòng sao chép mã đơn thủ công.
        </span>
      )}
    </div>
  );
}
