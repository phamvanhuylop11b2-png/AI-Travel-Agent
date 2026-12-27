import {
  AlertCircle,
  CheckCircle2,
  Home,
  Loader2,
  LogIn,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { loginAccount } from "@/api/authApi";
import { getErrorMessage } from "@/api/httpClient";
import { BrandLogo } from "@/components/common/BrandLogo";
import { PasswordInput } from "@/components/common/PasswordInput";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/utils/classNames";
import { resolvePostLoginDestination } from "@/utils/safeRedirect";
import { validateEmailValue } from "@/utils/validateAuthForm";

interface LoginLocationState {
  from?: string;
  notice?: string;
  noticeTone?: "success" | "warning" | "info";
  prefillEmail?: string;
}

export function LoginPage() {
  const {
    user,
    initializing,
    sessionNotice,
    clearSessionNotice,
    setAuthenticatedUser,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginLocationState | null) ?? null;

  const [email, setEmail] = useState(locationState?.prefillEmail ?? "");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const bannerMessage = locationState?.notice || sessionNotice || null;
  const bannerTone =
    locationState?.noticeTone || (sessionNotice ? "warning" : "info");

  useEffect(() => {
    if (initializing || !user) return;
    const destination = resolvePostLoginDestination(
      user.role,
      locationState?.from
    );
    navigate(destination, { replace: true });
  }, [initializing, user, locationState?.from, navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: { email?: string; password?: string } = {};
    const emailErr = validateEmailValue(email);
    if (emailErr) nextErrors.email = emailErr;
    if (!password) nextErrors.password = "Vui lòng nhập mật khẩu.";

    setFieldErrors(nextErrors);
    setErrorMessage(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const result = await loginAccount({
        email: email.trim().toLowerCase(),
        password,
      });
      clearSessionNotice();
      setAuthenticatedUser(result.user);
      const destination = resolvePostLoginDestination(
        result.user.role,
        locationState?.from
      );
      navigate(destination, { replace: true });
    } catch (err) {
      setErrorMessage(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page-shell">
      <div className="auth-card flex flex-col gap-4">
        <div className="flex flex-col items-center gap-1.5 text-center">
          <BrandLogo compact />
          <h1 className="mt-0.5 text-2xl font-semibold text-foreground">
            Đăng nhập
          </h1>
          <p className="text-sm text-muted-foreground">
            Đăng nhập để theo dõi đơn đặt dịch vụ và quản lý thông tin tài khoản.
          </p>
        </div>

        {bannerMessage && (
          <div
            className={cn(
              "flex items-start gap-2 px-3.5 py-2.5 text-sm font-medium",
              bannerTone === "success"
                ? "status-box-success"
                : bannerTone === "warning"
                  ? "status-box-warning"
                  : "status-box-info"
            )}
            role="status"
            data-testid="login-notice-banner"
          >
            {bannerTone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{bannerMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            className="status-box-error flex items-start gap-2 px-3.5 py-2.5 text-sm font-medium"
            role="alert"
            data-testid="login-error-banner"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-email"
              className="text-sm font-medium text-foreground"
            >
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              autoComplete="username"
              placeholder="name@example.com"
              className={cn(
                "form-field auth-form-input",
                fieldErrors.email && "form-field-error"
              )}
            />
            {fieldErrors.email && (
              <span className="field-error-text">{fieldErrors.email}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-password"
              className="text-sm font-medium text-foreground"
            >
              Mật khẩu
            </label>
            <PasswordInput
              id="login-password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu của bạn"
              className="auth-form-input"
              hasError={Boolean(fieldErrors.password)}
            />
            {fieldErrors.password && (
              <span className="field-error-text">{fieldErrors.password}</span>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="mt-1 w-full"
            data-testid="login-submit-button"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            <span>{submitting ? "Đang đăng nhập..." : "Đăng nhập"}</span>
          </Button>
        </form>

        <div className="flex flex-col gap-2.5 border-t border-border pt-4 text-center text-sm">
          <p className="text-muted-foreground">
            Chưa có tài khoản?{" "}
            <Link
              to={ROUTES.REGISTER}
              className="font-semibold text-primary hover:underline"
            >
              Đăng ký ngay
            </Link>
          </p>
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Quay về trang chủ</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

