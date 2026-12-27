import {
  CheckCircle2,
  Edit3,
  Loader2,
  Mail,
  Phone,
  Save,
  User,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { updateProfile } from "@/api/authApi";
import { ApiClientError, getErrorMessage } from "@/api/httpClient";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/utils/classNames";
import { formatDateTimeVn } from "@/utils/formatDate";
import {
  getUserInitials,
  validateFullNameValue,
  validateOptionalPhoneValue,
} from "@/utils/validateAuthForm";

export function ProfileInfoForm() {
  const { user, setAuthenticatedUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    phone?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user || editing) return;
    setFullName(user.fullName);
    setPhone(user.phone ?? "");
  }, [user, editing]);

  if (!user) return null;

  const isAdmin = user.role === "ADMIN";
  const initials = getUserInitials(user.fullName);

  const handleStartEdit = () => {
    setFullName(user.fullName);
    setPhone(user.phone ?? "");
    setFieldErrors({});
    setErrorMessage(null);
    setSuccessMessage(null);
    setEditing(true);
  };

  const handleCancelEdit = () => {
    setFullName(user.fullName);
    setPhone(user.phone ?? "");
    setFieldErrors({});
    setErrorMessage(null);
    setEditing(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: { fullName?: string; phone?: string } = {};
    const nameErr = validateFullNameValue(fullName);
    if (nameErr) nextErrors.fullName = nameErr;
    const phoneErr = validateOptionalPhoneValue(phone);
    if (phoneErr) nextErrors.phone = phoneErr;

    setFieldErrors(nextErrors);
    setErrorMessage(null);
    setSuccessMessage(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const updated = await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim() ? phone.trim() : null,
      });
      setAuthenticatedUser(updated);
      setEditing(false);
      setSuccessMessage("Đã cập nhật thông tin cá nhân thành công.");
    } catch (err) {
      if (err instanceof ApiClientError && err.fields?.length) {
        const mapped: { fullName?: string; phone?: string } = {};
        for (const item of err.fields) {
          if (item.field === "fullName") mapped.fullName = item.message;
          if (item.field === "phone") mapped.phone = item.message;
        }
        setFieldErrors(mapped);
      }
      setErrorMessage(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="surface-card flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3.5">
          <span
            className="user-avatar user-avatar-lg"
            aria-hidden="true"
            data-testid="profile-avatar"
          >
            {initials}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-foreground">
                {user.fullName}
              </h2>
              <Badge variant={isAdmin ? "default" : "secondary"}>
                {isAdmin ? "Quản trị (ADMIN)" : "Khách hàng"}
              </Badge>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>

        {!editing && (
          <Button
            type="button"
            variant="outline"
            onClick={handleStartEdit}
            data-testid="profile-edit-button"
          >
            <Edit3 className="h-4 w-4" />
            <span>Chỉnh sửa thông tin</span>
          </Button>
        )}
      </div>

      {successMessage && (
        <div
          className="status-box-success flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium"
          role="status"
          data-testid="profile-success-banner"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          className="status-box-error px-3.5 py-2.5 text-sm font-medium"
          role="alert"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="profile-full-name"
              className="flex items-center gap-1.5 text-sm font-medium text-foreground"
            >
              <User className="h-4 w-4 text-primary" />
              <span>Họ và tên</span>
            </label>
            <input
              id="profile-full-name"
              name="fullName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={!editing || submitting}
              autoComplete="name"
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
              htmlFor="profile-phone"
              className="flex items-center gap-1.5 text-sm font-medium text-foreground"
            >
              <Phone className="h-4 w-4 text-primary" />
              <span>Số điện thoại</span>
            </label>
            <input
              id="profile-phone"
              name="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={!editing || submitting}
              placeholder="Chưa cập nhật số điện thoại"
              autoComplete="tel"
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
              htmlFor="profile-email"
              className="flex items-center gap-1.5 text-sm font-medium text-foreground"
            >
              <Mail className="h-4 w-4 text-primary" />
              <span>Email (chỉ đọc)</span>
            </label>
            <input
              id="profile-email"
              type="email"
              value={user.email}
              readOnly
              disabled
              className="form-field"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">
              Ngày tạo tài khoản
            </span>
            <div className="form-field flex items-center bg-muted text-muted-foreground">
              {formatDateTimeVn(user.createdAt)}
            </div>
          </div>
        </div>

        {editing && (
          <div className="flex flex-wrap items-center justify-start gap-2 pt-2 xl:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleCancelEdit}
              disabled={submitting}
              data-testid="profile-cancel-button"
            >
              <X className="h-4 w-4" />
              <span>Hủy chỉnh sửa</span>
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              data-testid="profile-save-button"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{submitting ? "Đang lưu..." : "Lưu thay đổi"}</span>
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}

