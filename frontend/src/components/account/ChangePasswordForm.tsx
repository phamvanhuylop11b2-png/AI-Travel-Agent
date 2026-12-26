import { KeyRound, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { changePassword } from "@/api/authApi";
import { ApiClientError, getErrorMessage } from "@/api/httpClient";
import { PasswordInput } from "@/components/common/PasswordInput";
import { Button } from "@/components/ui/Button";
import { ROUTES } from "@/constants/appConfig";
import { useAuth } from "@/hooks/useAuth";
import {
  PASSWORD_MIN_LENGTH,
  validateChangePasswordForm,
  type ChangePasswordFieldErrors,
} from "@/utils/validateAuthForm";

export function ChangePasswordForm() {
  const { clearLocalSession } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ChangePasswordFieldErrors>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const validationErrors = validateChangePasswordForm({
      currentPassword,
      newPassword,
      confirmNewPassword,
    });
    setFieldErrors(validationErrors);
    setErrorMessage(null);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      const result = await changePassword({
        currentPassword,
        newPassword,
        confirmNewPassword,
      });
      clearLocalSession(null, true);
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: {
          notice:
            result.message ||
            "Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.",
          noticeTone: "success",
        },
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.fields?.length) {
        const mapped: ChangePasswordFieldErrors = {};
        for (const item of err.fields) {
          if (item.field === "currentPassword") {
            mapped.currentPassword = item.message;
          } else if (item.field === "newPassword") {
            mapped.newPassword = item.message;
          } else if (item.field === "confirmNewPassword") {
            mapped.confirmNewPassword = item.message;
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
    <section
      id="change-password"
      className="surface-card flex flex-col gap-4 p-5 sm:p-6"
    >
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <KeyRound className="h-5 w-5 text-primary" />
        <div>
          <h2 className="text-lg font-bold text-foreground">Đổi mật khẩu</h2>
          <p className="text-xs text-muted-foreground">
            Mật khẩu mới cần tối thiểu {PASSWORD_MIN_LENGTH} ký tự. Sau khi đổi
            mật khẩu, phiên hiện tại sẽ đăng xuất và bạn cần đăng nhập lại.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div
          className="status-box-error px-3.5 py-2.5 text-sm font-medium"
          role="alert"
          data-testid="change-password-error"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="current-password"
            className="text-sm font-medium text-foreground"
          >
            Mật khẩu hiện tại
          </label>
          <PasswordInput
            id="current-password"
            name="currentPassword"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={submitting}
            autoComplete="current-password"
            placeholder="Nhập mật khẩu hiện tại"
            hasError={Boolean(fieldErrors.currentPassword)}
          />
          {fieldErrors.currentPassword && (
            <span className="field-error-text">
              {fieldErrors.currentPassword}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-password"
              className="text-sm font-medium text-foreground"
            >
              Mật khẩu mới
            </label>
            <PasswordInput
              id="new-password"
              name="newPassword"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={submitting}
              autoComplete="new-password"
              placeholder={`Tối thiểu ${PASSWORD_MIN_LENGTH} ký tự`}
              hasError={Boolean(fieldErrors.newPassword)}
            />
            {fieldErrors.newPassword && (
              <span className="field-error-text">{fieldErrors.newPassword}</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="confirm-new-password"
              className="text-sm font-medium text-foreground"
            >
              Xác nhận mật khẩu mới
            </label>
            <PasswordInput
              id="confirm-new-password"
              name="confirmNewPassword"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              disabled={submitting}
              autoComplete="new-password"
              placeholder="Nhập lại mật khẩu mới"
              hasError={Boolean(fieldErrors.confirmNewPassword)}
            />
            {fieldErrors.confirmNewPassword && (
              <span className="field-error-text">
                {fieldErrors.confirmNewPassword}
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            disabled={submitting}
            data-testid="change-password-submit"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? "Đang cập nhật..." : "Đổi mật khẩu"}</span>
          </Button>
        </div>
      </form>
    </section>
  );
}

