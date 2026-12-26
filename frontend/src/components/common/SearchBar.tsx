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
      className={cn("flex w-full flex-col gap-2 sm:flex-row sm:items-center", className)}
      role="search"
    >
      <div className="relative flex-1">
        <Search
          className="search-input-icon h-4 w-4"
          aria-hidden="true"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label="Tìm kiếm dịch vụ du lịch"
          className="form-field form-field-search"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Xóa từ khóa tìm kiếm"
            className="search-clear-button"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {showSubmitButton && (
        <Button type="submit" size="lg" className="shrink-0">
          <Search className="h-4 w-4" />
          <span>{submitLabel}</span>
        </Button>
      )}
    </form>
  );
}
