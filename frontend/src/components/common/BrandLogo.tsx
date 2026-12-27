import { useId } from "react";
import { APP_NAME } from "@/constants/appConfig";
import { cn } from "@/utils/classNames";

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Biểu trưng dự án Du lịch Thái Nguyên kết hợp ghim địa điểm du lịch và ánh sao AI
 * trên hệ màu tím-hồng đặc trưng.
 */
export function BrandLogo({ compact = false, className }: BrandLogoProps) {
  const gradId = useId();

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="h-8 w-8 shrink-0"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5B21B6" />
            <stop offset="52%" stopColor="#A21CAF" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="11" fill={`url(#${gradId})`} />
        <path
          d="M18 8.5C13.86 8.5 10.5 11.86 10.5 16C10.5 21.1 18 27.5 18 27.5C18 27.5 25.5 21.1 25.5 16C25.5 11.86 22.14 8.5 18 8.5Z"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M18 12.2L19.15 14.85L21.8 16L19.15 17.15L18 19.8L16.85 17.15L14.2 16L16.85 14.85L18 12.2Z"
          fill="#FFFFFF"
        />
      </svg>
      <span
        className={cn(
          "font-bold tracking-tight text-primary",
          compact ? "text-sm lg:text-base" : "text-base lg:text-lg"
        )}
      >
        {APP_NAME}
      </span>
    </span>
  );
}

