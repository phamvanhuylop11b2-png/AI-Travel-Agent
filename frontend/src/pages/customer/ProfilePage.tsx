import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { ChangePasswordForm } from "@/components/account/ChangePasswordForm";
import { ProfileInfoForm } from "@/components/account/ProfileInfoForm";

export function ProfilePage() {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash !== "#change-password") return;
    const section = document.getElementById("change-password");
    section?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Thông tin cá nhân
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Quản lý hồ sơ liên hệ và bảo mật mật khẩu cho tài khoản của bạn.
        </p>
      </div>

      <ProfileInfoForm />
      <ChangePasswordForm />
    </div>
  );
}

