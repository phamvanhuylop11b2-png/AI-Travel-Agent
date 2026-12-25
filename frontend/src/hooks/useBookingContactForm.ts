import { useCallback, useState } from "react";
import { validateContactFields } from "@/utils/validateBookingForm";

export interface BookingContactErrors {
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
}

export function useBookingContactForm() {
  const [contactName, setContactName] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [contactEmail, setContactEmail] = useState<string>("");
  const [contactErrors, setContactErrors] = useState<BookingContactErrors>({});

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

