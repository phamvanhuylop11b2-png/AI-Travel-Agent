import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { validateContactFields } from "@/utils/validateBookingForm";

export interface BookingContactErrors {
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
}

export function useBookingContactForm() {
  const { user } = useAuth();
  const [contactName, setContactNameState] = useState<string>(
    () => user?.fullName ?? ""
  );
  const [contactPhone, setContactPhoneState] = useState<string>(
    () => user?.phone ?? ""
  );
  const [contactEmail, setContactEmailState] = useState<string>(
    () => user?.email ?? ""
  );
  const [contactErrors, setContactErrors] = useState<BookingContactErrors>({});

  const dirtyRef = useRef({ name: false, phone: false, email: false });
  const prevUserIdRef = useRef<string | null>(user?.id ?? null);

  // Gợi ý điền sẵn thông tin liên hệ từ tài khoản đang đăng nhập mà không ghi đè dữ liệu khách đang nhập,
  // đồng thời dọn sạch dữ liệu cũ khi đăng xuất hoặc đổi sang tài khoản khác.
  useEffect(() => {
    const nextUserId = user?.id ?? null;
    const prevUserId = prevUserIdRef.current;

    if (prevUserId !== nextUserId) {
      prevUserIdRef.current = nextUserId;
      if (prevUserId !== null) {
        dirtyRef.current = { name: false, phone: false, email: false };
        setContactNameState(user?.fullName ?? "");
        setContactPhoneState(user?.phone ?? "");
        setContactEmailState(user?.email ?? "");
        setContactErrors({});
        return;
      }
    }

    if (!user) return;
    if (!dirtyRef.current.name) {
      setContactNameState((prev) => (prev.trim() ? prev : user.fullName || ""));
    }
    if (!dirtyRef.current.phone) {
      setContactPhoneState((prev) => (prev.trim() ? prev : user.phone || ""));
    }
    if (!dirtyRef.current.email) {
      setContactEmailState((prev) => (prev.trim() ? prev : user.email || ""));
    }
  }, [user]);

  const setContactName = useCallback((value: string) => {
    dirtyRef.current.name = true;
    setContactNameState(value);
  }, []);

  const setContactPhone = useCallback((value: string) => {
    dirtyRef.current.phone = true;
    setContactPhoneState(value);
  }, []);

  const setContactEmail = useCallback((value: string) => {
    dirtyRef.current.email = true;
    setContactEmailState(value);
  }, []);

  const handleContactBlur = useCallback(
    (field: "contactName" | "contactPhone" | "contactEmail") => {
      const nextErrors = validateContactFields({
        contactName,
        contactPhone,
        contactEmail,
      });
      setContactErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
    },
    [contactName, contactPhone, contactEmail]
  );

  const validateContactNow = useCallback(() => {
    const nextErrors = validateContactFields({
      contactName,
      contactPhone,
      contactEmail,
    });
    setContactErrors(nextErrors);
    return nextErrors;
  }, [contactName, contactPhone, contactEmail]);

  const trimmedContact = {
    name: contactName.trim(),
    phone: contactPhone.trim(),
    email: contactEmail.trim(),
  };

  return {
    contactName,
    contactPhone,
    contactEmail,
    contactErrors,
    setContactName,
    setContactPhone,
    setContactEmail,
    setContactErrors,
    handleContactBlur,
    validateContactNow,
    trimmedContact,
  };
}
