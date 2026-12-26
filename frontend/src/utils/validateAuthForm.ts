export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 512;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHAR_PATTERN = /^[0-9+.\-\s()]+$/;

export function getUserInitials(fullName: string | null | undefined): string {
  const cleaned = (fullName || "").trim();
  if (!cleaned) return "U";
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0] ?? ""}${words[words.length - 1][0] ?? ""}`.toUpperCase();
}

export function validateEmailValue(email: string): string | undefined {
  const trimmed = email.trim();
  if (!trimmed) return "Vui lòng nhập địa chỉ email.";
  if (trimmed.length > 254 || !EMAIL_PATTERN.test(trimmed)) {
    return "Địa chỉ email không hợp lệ.";
  }
  return undefined;
}

export function validateFullNameValue(fullName: string): string | undefined {
  const trimmed = fullName.trim();
  if (!trimmed) return "Vui lòng nhập họ và tên.";
  if (trimmed.length < 2) return "Họ và tên phải có ít nhất 2 ký tự.";
  if (trimmed.length > 120) return "Họ và tên không được vượt quá 120 ký tự.";
  return undefined;
}

export function validateOptionalPhoneValue(phone: string): string | undefined {
  const trimmed = phone.trim();
  if (!trimmed) return undefined;
  if (trimmed.length < 8 || trimmed.length > 20) {
    return "Số điện thoại phải từ 8 đến 20 ký tự.";
  }
  if (!PHONE_CHAR_PATTERN.test(trimmed)) {
    return "Số điện thoại chỉ được chứa chữ số và ký tự +, -, ., (), khoảng trắng.";
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) {
    return "Số điện thoại phải có từ 8 đến 15 chữ số.";
  }
  return undefined;
}

export function validateNewPasswordValue(password: string): string | undefined {
  if (!password) return "Vui lòng nhập mật khẩu.";
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự (có thể dùng cụm mật khẩu dài).`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Mật khẩu không được vượt quá ${PASSWORD_MAX_LENGTH} ký tự.`;
  }
  if (password.trim().length === 0) {
    return "Mật khẩu không được chỉ gồm khoảng trắng.";
  }
  return undefined;
}

export interface RegisterFieldErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}

export function validateRegisterForm(values: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};
  const fullNameErr = validateFullNameValue(values.fullName);
  if (fullNameErr) errors.fullName = fullNameErr;

  const emailErr = validateEmailValue(values.email);
  if (emailErr) errors.email = emailErr;

  const phoneErr = validateOptionalPhoneValue(values.phone);
  if (phoneErr) errors.phone = phoneErr;

  const passwordErr = validateNewPasswordValue(values.password);
  if (passwordErr) errors.password = passwordErr;

  if (!values.confirmPassword) {
    errors.confirmPassword = "Vui lòng xác nhận lại mật khẩu.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Xác nhận mật khẩu không khớp.";
  }

  return errors;
}

export interface ChangePasswordFieldErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmNewPassword?: string;
}

export function validateChangePasswordForm(values: {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}): ChangePasswordFieldErrors {
  const errors: ChangePasswordFieldErrors = {};
  if (!values.currentPassword) {
    errors.currentPassword = "Vui lòng nhập mật khẩu hiện tại.";
  }

  const newErr = validateNewPasswordValue(values.newPassword);
  if (newErr) {
    errors.newPassword = newErr;
  } else if (values.newPassword === values.currentPassword) {
    errors.newPassword = "Mật khẩu mới phải khác mật khẩu hiện tại.";
  }

  if (!values.confirmNewPassword) {
    errors.confirmNewPassword = "Vui lòng xác nhận mật khẩu mới.";
  } else if (values.confirmNewPassword !== values.newPassword) {
    errors.confirmNewPassword = "Xác nhận mật khẩu mới không khớp.";
  }

  return errors;
}

