import { AlertCircle, Home, Loader2, UserPlus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { registerAccount } from "@/api/authApi";
import { ApiClientError, getErrorMessage } from "@/api/httpClient";
import { PasswordInput } from "@/components/common/PasswordInput";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/utils/classNames";
import { resolvePostLoginDestination } from "@/utils/safeRedirect";
import {
  PASSWORD_MIN_LENGTH,
  validateRegisterForm,
  type RegisterFieldErrors,
} from "@/utils/validateAuthForm";

export function RegisterPage() {
  const { user, initializing } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initializing || !user) return;
    navigate(resolvePostLoginDestination(user.role, null), { replace: true });
  }, [initializing, user, navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const validationErrors = validateRegisterForm({
      fullName,
      email,
      phone,
      password,
      confirmPassword,
    });
    setFieldErrors(validationErrors);
    setErrorMessage(null);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const result = await registerAccount({
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: phone.trim() ? phone.trim() : null,
        password,
        confirmPassword,
      });

      navigate(ROUTES.LOGIN, {
        replace: true,
        state: {
          notice:
            result.message ||
            "Đăng ký tài khoản thành công. Vui lòng đăng nhập để tiếp tục.",
          noticeTone: "success",
          prefillEmail: normalizedEmail,
        },
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.fields?.length) {
        const mapped: RegisterFieldErrors = {};
        for (const item of err.fields) {
          if (item.field === "fullName") mapped.fullName = item.message;
          if (item.field === "email") mapped.email = item.message;
          if (item.field === "phone") mapped.phone = item.message;
          if (item.field === "password") mapped.password = item.message;
          if (item.field === "confirmPassword") {
            mapped.confirmPassword = item.message;
          }
        }
        setFieldErrors(mapped);
      }
      setErrorMessage(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page-shell">
      <div className="auth-card flex flex-col gap-5">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="text-2xl font-bold text-foreground">
            Đăng ký tài khoản
          </h1>
          <p className="text-sm text-muted-foreground">
            Tạo tài khoản khách hàng để lưu thông tin đặt phòng, đặt tour nhanh
            hơn và tra cứu lịch sử đơn dễ dàng.
          </p>
        </div>

        {errorMessage && (
          <div
            className="status-box-error flex items-start gap-2 px-3.5 py-2.5 text-sm font-medium"
            role="alert"
            data-testid="register-error-banner"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-full-name"
              className="text-sm font-medium text-foreground"
            >
              Họ và tên <span className="text-destructive">*</span>
            </label>
            <input
              id="register-full-name"
              name="fullName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={submitting}
              autoComplete="name"
              placeholder="Nguyễn Văn An"
              className={cn(
                "form-field",
                fieldErrors.fullName && "form-field-error"
              )}
            />
            {fieldErrors.fullName && (
              <span className="field-error-text">{fieldErrors.fullName}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-email"
              className="text-sm font-medium text-foreground"
            >
              Email <span className="text-destructive">*</span>
            </label>
            <input
              id="register-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              autoComplete="email"
              placeholder="name@example.com"
              className={cn(
                "form-field",
                fieldErrors.email && "form-field-error"
              )}
            />
            {fieldErrors.email && (
              <span className="field-error-text">{fieldErrors.email}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-phone"
              className="text-sm font-medium text-foreground"
            >
              Số điện thoại{" "}
              <span className="text-xs font-normal text-muted-foreground">
                (không bắt buộc)
              </span>
            </label>
            <input
              id="register-phone"
              name="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={submitting}
              autoComplete="tel"
              placeholder="0912345678"
              className={cn(
                "form-field",
                fieldErrors.phone && "form-field-error"
              )}
            />
            {fieldErrors.phone && (
              <span className="field-error-text">{fieldErrors.phone}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-password"
              className="text-sm font-medium text-foreground"
            >
              Mật khẩu <span className="text-destructive">*</span>
            </label>
            <PasswordInput
              id="register-password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              autoComplete="new-password"
              placeholder={`Tối thiểu ${PASSWORD_MIN_LENGTH} ký tự`}
              hasError={Boolean(fieldErrors.password)}
            />
            <span className="text-xs text-muted-foreground">
              Tối thiểu {PASSWORD_MIN_LENGTH} ký tự (hỗ trợ cụm mật khẩu dài).
            </span>
            {fieldErrors.password && (
              <span className="field-error-text">{fieldErrors.password}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-confirm-password"
              className="text-sm font-medium text-foreground"
            >
              Xác nhận mật khẩu <span className="text-destructive">*</span>
            </label>
            <PasswordInput
              id="register-confirm-password"
              name="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={submitting}
              autoComplete="new-password"
              placeholder="Nhập lại mật khẩu"
              hasError={Boolean(fieldErrors.confirmPassword)}
            />
            {fieldErrors.confirmPassword && (
              <span className="field-error-text">
                {fieldErrors.confirmPassword}
              </span>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="mt-1 w-full"
            data-testid="register-submit-button"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>{submitting ? "Đang tạo tài khoản..." : "Đăng ký"}</span>
          </Button>
        </form>

        <div className="flex flex-col gap-2.5 border-t border-border pt-4 text-center text-sm">
          <p className="text-muted-foreground">
            Đã có tài khoản?{" "}
            <Link
              to={ROUTES.LOGIN}
              className="font-semibold text-primary hover:underline"
            >
              Đăng nhập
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

