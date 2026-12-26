const LEGACY_ACCESS_TOKEN_KEY = "travel_ai_access_token";
const CSRF_COOKIE_NAME = "travel_ai_csrf";

/**
 * Xóa khóa JWT cũ trong localStorage (nếu còn sót từ bản trước).
 * Ứng dụng web dùng HttpOnly Cookie cho phiên đăng nhập, tuyệt đối không lưu JWT vào localStorage.
 */
export function clearLegacyAccessToken(): void {
  try {
    window.localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage
  }
}

export function getCsrfTokenFromCookie(): string | null {
  if (typeof document === "undefined" || !document.cookie) {
    return null;
  }

  const pairs = document.cookie.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    if (key !== CSRF_COOKIE_NAME) continue;
    const rawValue = pair.slice(idx + 1).trim();
    try {
      return decodeURIComponent(rawValue) || null;
    } catch {
      return rawValue || null;
    }
  }
  return null;
}
