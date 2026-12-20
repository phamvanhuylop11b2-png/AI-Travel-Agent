import { Search, X } from "lucide-react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/classNames";

interface SearchBarProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit?: (keyword: string) => void;
  placeholder?: string;
  submitLabel?: string;
  showSubmitButton?: boolean;
  className?: string;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = "Tìm kiếm khách sạn, tour du lịch theo tên hoặc khu vực...",
  submitLabel = "Tìm kiếm",
  showSubmitButton = true,
  className,
}: SearchBarProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit?.(value.trim());
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn("flex w-full flex-col gap-2 sm:flex-row", className)}
      role="search"
    >
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label="Tìm kiếm dịch vụ du lịch"
          className="form-field h-11 pl-10 pr-9"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Xóa từ khóa tìm kiếm"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {showSubmitButton && (
        <Button type="submit" className="h-11 px-6">
          <Search className="h-4 w-4" />
          <span>{submitLabel}</span>
        </Button>
      )}
    </form>
  );
}

