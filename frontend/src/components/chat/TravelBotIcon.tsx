interface TravelBotIconProps {
  className?: string;
}

/**
 * Biểu tượng SVG robot du lịch nguyên bản tông trắng-tím cho Trợ lý AI Thái Nguyên.
 */
export function TravelBotIcon({ className = "h-7 w-7" }: TravelBotIconProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Ăng-ten ánh sao dẫn đường */}
      <line
        x1="18"
        y1="6.5"
        x2="18"
        y2="11"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="18" cy="5.5" r="2.3" fill="currentColor" />
      {/* Thân đầu robot bo mềm */}
      <rect
        x="7"
        y="11"
        width="22"
        height="17"
        rx="7.5"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="rgba(255,255,255,0.14)"
      />
      {/* Tai hai bên */}
      <rect x="4" y="16.5" width="2.8" height="6" rx="1.4" fill="currentColor" />
      <rect x="29.2" y="16.5" width="2.8" height="6" rx="1.4" fill="currentColor" />
      {/* Đôi mắt thân thiện */}
      <circle cx="13.8" cy="18.8" r="2" fill="currentColor" />
      <circle cx="22.2" cy="18.8" r="2" fill="currentColor" />
      {/* Nụ cười nhẹ */}
      <path
        d="M14.5 23.2C15.5 24.4 20.5 24.4 21.5 23.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

