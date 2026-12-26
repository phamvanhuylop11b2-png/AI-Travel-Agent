import { useEffect, useRef } from "react";

const DEFAULT_MIN_INTERVAL_MS = 400;

/**
 * Làm mới dữ liệu tự động khi người dùng chuyển từ tab khác quay lại
 * (hidden -> visible) hoặc quay lại từ bộ nhớ đệm trình duyệt (pageshow persisted).
 * Có khóa chống lặp tối thiểu để không bao giờ phát sinh vòng lặp request vô hạn.
 */
export function useVisibilityRefresh(
  onRefresh: () => void,
  enabled = true,
  minIntervalMs = DEFAULT_MIN_INTERVAL_MS
) {
  const callbackRef = useRef(onRefresh);
  const wasHiddenRef = useRef<boolean>(false);
  const lastRefreshAtRef = useRef<number>(0);

  callbackRef.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;

    const triggerOnce = () => {
      const now = Date.now();
      if (now - lastRefreshAtRef.current < minIntervalMs) return;
      lastRefreshAtRef.current = now;
      callbackRef.current();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        wasHiddenRef.current = true;
        return;
      }
      if (document.visibilityState === "visible" && wasHiddenRef.current) {
        wasHiddenRef.current = false;
        triggerOnce();
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        triggerOnce();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [enabled, minIntervalMs]);
}
