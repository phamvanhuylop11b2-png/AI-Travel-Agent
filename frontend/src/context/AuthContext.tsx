import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  fetchCurrentUser,
  logoutAccount,
  type AuthUser,
  type UserRole,
} from "@/api/authApi";
import {
  ApiClientError,
  isRequestCanceled,
  registerSessionExpiredListener,
} from "@/api/httpClient";
import { broadcastAuthSync, subscribeAuthSync } from "@/utils/authSync";
import { clearUserPendingBookings } from "@/utils/bookingPendingStorage";
import {
  clearLegacyAccessToken,
  getCsrfTokenFromCookie,
} from "@/utils/tokenStorage";

export type { AuthUser, UserRole };

export interface LogoutResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  initializing: boolean;
  isAuthenticated: boolean;
  sessionNotice: string | null;
  authNetworkError: string | null;
  logoutError: string | null;
  clearSessionNotice: () => void;
  clearLogoutError: () => void;
  setAuthenticatedUser: (nextUser: AuthUser, broadcast?: boolean) => void;
  refreshProfile: () => Promise<AuthUser | null>;
  retryAuthCheck: () => void;
  clearLocalSession: (notice?: string | null, broadcast?: boolean) => void;
  logout: () => Promise<LogoutResult>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

function isNetworkOrServerFailure(err: unknown): boolean {
  if (!(err instanceof ApiClientError)) return false;
  return err.statusCode === 0 || err.statusCode >= 500;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [authNetworkError, setAuthNetworkError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [checkTick, setCheckTick] = useState<number>(0);
  const userRef = useRef<AuthUser | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearLocalSession = useCallback(
    (notice?: string | null, broadcast: boolean = false) => {
      clearLegacyAccessToken();
      clearUserPendingBookings();
      userRef.current = null;
      setUser(null);
      setAuthNetworkError(null);
      setLogoutError(null);
      if (notice !== undefined) {
        setSessionNotice(notice);
      }
      if (broadcast) {
        broadcastAuthSync("LOGOUT");
      }
    },
    []
  );

  const setAuthenticatedUser = useCallback(
    (nextUser: AuthUser, broadcast: boolean = true) => {
      clearLegacyAccessToken();
      userRef.current = nextUser;
      setUser(nextUser);
      setSessionNotice(null);
      setAuthNetworkError(null);
      setLogoutError(null);
      if (broadcast) {
        broadcastAuthSync("LOGIN");
      }
    },
    []
  );

  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);
  const clearLogoutError = useCallback(() => setLogoutError(null), []);
  const retryAuthCheck = useCallback(() => {
    setAuthNetworkError(null);
    setInitializing(true);
    setCheckTick((prev) => prev + 1);
  }, []);

  const refreshProfile = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const profile = await fetchCurrentUser();
      userRef.current = profile;
      setUser(profile);
      setAuthNetworkError(null);
      return profile;
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        clearLocalSession(
          "Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại."
        );
      }
      return null;
    }
  }, [clearLocalSession]);

  const logout = useCallback(async (): Promise<LogoutResult> => {
    setLogoutError(null);
    try {
      await logoutAccount();
      clearLocalSession(null, true);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        clearLocalSession(null, true);
        return { ok: true };
      }
      const message =
        "Không thể kết nối máy chủ để đăng xuất. Phiên của bạn vẫn đang hoạt động — vui lòng kiểm tra mạng và bấm Đăng xuất lại.";
      setLogoutError(message);
      return { ok: false, error: message };
    }
  }, [clearLocalSession]);

  // Trình xử lý phiên hết hạn toàn cục: chỉ kích hoạt khi trước đó đang có phiên hợp lệ
  useEffect(() => {
    registerSessionExpiredListener(() => {
      if (!userRef.current) return;
      clearLocalSession(
        "Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi. Vui lòng đăng nhập lại.",
        true
      );
    });
    return () => {
      registerSessionExpiredListener(null);
    };
  }, [clearLocalSession]);

  // Đồng bộ trạng thái đăng xuất/đăng nhập giữa các tab cùng trình duyệt
  useEffect(() => {
    return subscribeAuthSync((eventType) => {
      if (eventType === "LOGOUT") {
        clearLocalSession(null, false);
        return;
      }
      if (getCsrfTokenFromCookie()) {
        void fetchCurrentUser(undefined, { skipSessionExpiredHandler: true })
          .then((profile) => {
            userRef.current = profile;
            setUser(profile);
            setAuthNetworkError(null);
          })
          .catch(() => {
            // Bỏ qua lỗi nền khi đồng bộ tab
          });
      }
    });
  }, [clearLocalSession]);

  // Khôi phục phiên từ HttpOnly Cookie khi mở ứng dụng hoặc F5
  useEffect(() => {
    clearLegacyAccessToken();
    if (!getCsrfTokenFromCookie()) {
      userRef.current = null;
      setUser(null);
      setAuthNetworkError(null);
      setInitializing(false);
      return;
    }

    const controller = new AbortController();

    fetchCurrentUser(controller.signal, { skipSessionExpiredHandler: true })
      .then((profile) => {
        userRef.current = profile;
        setUser(profile);
        setAuthNetworkError(null);
      })
      .catch((err) => {
        if (isRequestCanceled(err)) return;
        userRef.current = null;
        setUser(null);
        if (isNetworkOrServerFailure(err)) {
          setAuthNetworkError(
            "Không thể kết nối máy chủ để kiểm tra phiên đăng nhập. Vui lòng kiểm tra mạng và thử lại."
          );
          return;
        }
        setAuthNetworkError(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setInitializing(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [checkTick]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      isAuthenticated: Boolean(user),
      sessionNotice,
      authNetworkError,
      logoutError,
      clearSessionNotice,
      clearLogoutError,
      setAuthenticatedUser,
      refreshProfile,
      retryAuthCheck,
      clearLocalSession,
      logout,
    }),
    [
      user,
      initializing,
      sessionNotice,
      authNetworkError,
      logoutError,
      clearSessionNotice,
      clearLogoutError,
      setAuthenticatedUser,
      refreshProfile,
      retryAuthCheck,
      clearLocalSession,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
