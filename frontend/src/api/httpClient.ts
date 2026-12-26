import axios, { AxiosError } from "axios";
import { API_BASE_URL } from "@/constants/appConfig";
import { getCsrfTokenFromCookie } from "@/utils/tokenStorage";

export interface ApiErrorField {
  field: string;
  message: string;
}

interface BackendErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    fields?: ApiErrorField[];
    details?: Record<string, unknown>;
  };
}

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fields?: ApiErrorField[];
  public readonly details?: Record<string, unknown>;
  public readonly isCanceled: boolean;

  constructor(params: {
    statusCode: number;
    code: string;
    message: string;
    fields?: ApiErrorField[];
    details?: Record<string, unknown>;
    isCanceled?: boolean;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.fields = params.fields;
    this.details = params.details;
    this.isCanceled = params.isCanceled ?? false;
  }
}

export function isRequestCanceled(error: unknown): boolean {
  if (error instanceof ApiClientError && error.isCanceled) return true;
  if (axios.isCancel(error)) return true;
  if (error instanceof DOMException && error.name === "AbortError") return true;
  return false;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Đã xảy ra lỗi không xác định. Vui lòng thử lại sau.";
}

type SessionExpiredListener = () => void;
let sessionExpiredListener: SessionExpiredListener | null = null;

export function registerSessionExpiredListener(
  listener: SessionExpiredListener | null
): void {
  sessionExpiredListener = listener;
}

const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);

function isProtectedAuthEndpoint(url: string | undefined): boolean {
  if (!url) return false;
  const normalized = url.toLowerCase();
  if (
    normalized.includes("/auth/login") ||
    normalized.includes("/auth/register")
  ) {
    return false;
  }
  return (
    normalized.includes("/auth/me") ||
    normalized.includes("/auth/logout") ||
    normalized.includes("/auth/change-password") ||
    normalized.includes("/bookings/my") ||
    normalized === "/bookings" ||
    normalized.endsWith("/bookings") ||
    normalized.includes("/admin/")
  );
}

export const httpClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

httpClient.interceptors.request.use((config) => {
  const method = (config.method || "get").toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const csrfToken = getCsrfTokenFromCookie();
    if (csrfToken) {
      config.headers["X-CSRF-Token"] = csrfToken;
    }
  }
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<BackendErrorEnvelope>) => {
    if (axios.isCancel(error) || error.code === "ERR_CANCELED") {
      return Promise.reject(
        new ApiClientError({
          statusCode: 0,
          code: "REQUEST_CANCELED",
          message: "Yêu cầu đã được hủy.",
          isCanceled: true,
        })
      );
    }

    if (!error.response) {
      const isTimeout = error.code === "ECONNABORTED";
      return Promise.reject(
        new ApiClientError({
          statusCode: 0,
          code: isTimeout ? "REQUEST_TIMEOUT" : "NETWORK_ERROR",
          message: isTimeout
            ? "Máy chủ phản hồi quá lâu. Vui lòng thử lại."
            : "Không thể kết nối đến máy chủ dữ liệu. Hãy kiểm tra Backend đã chạy chưa.",
        })
      );
    }

    const status = error.response.status;
    const apiErr = error.response.data?.error;
    const code = apiErr?.code || `HTTP_${status}`;

    // Chỉ báo hết phiên khi API cần xác thực trả 401 AUTH_REQUIRED (không áp dụng cho lỗi mạng hay API công khai)
    const skipHandler = Boolean(
      (error.config as { skipSessionExpiredHandler?: boolean } | undefined)
        ?.skipSessionExpiredHandler
    );
    if (
      status === 401 &&
      code === "AUTH_REQUIRED" &&
      !skipHandler &&
      isProtectedAuthEndpoint(error.config?.url)
    ) {
      sessionExpiredListener?.();
    }

    const fallbackMsg =
      status === 404
        ? "Không tìm thấy dữ liệu yêu cầu."
        : status >= 500
          ? "Máy chủ đang gặp sự cố tạm thời. Vui lòng thử lại sau."
          : "Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.";

    return Promise.reject(
      new ApiClientError({
        statusCode: status,
        code,
        message: apiErr?.message || fallbackMsg,
        fields: apiErr?.fields,
        details: apiErr?.details,
      })
    );
  }
);
