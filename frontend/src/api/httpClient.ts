import axios, { AxiosError } from "axios";
import { API_BASE_URL } from "@/constants/appConfig";
import { getAccessToken } from "@/utils/tokenStorage";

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

export const httpClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

httpClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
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
    const fallbackMsg =
      status === 404
        ? "Không tìm thấy dữ liệu yêu cầu."
        : status >= 500
          ? "Máy chủ đang gặp sự cố tạm thời. Vui lòng thử lại sau."
          : "Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.";

    return Promise.reject(
      new ApiClientError({
        statusCode: status,
        code: apiErr?.code || `HTTP_${status}`,
        message: apiErr?.message || fallbackMsg,
        fields: apiErr?.fields,
        details: apiErr?.details,
      })
    );
  }
);
