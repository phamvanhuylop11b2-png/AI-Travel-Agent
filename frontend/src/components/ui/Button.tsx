import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/classNames";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default: "btn-primary-gradient font-semibold",
        secondary: "btn-lavender font-semibold",
        outline:
          "border border-purple-border bg-card text-foreground hover:bg-purple-bg hover:text-primary",
        ghost: "text-foreground hover:bg-purple-soft hover:text-primary",
        destructive:
          "bg-destructive text-destructive-foreground hover:opacity-90",
      },
      size: {
        default: "min-h-11 h-11 px-4 py-2 sm:min-h-10 sm:h-10",
        sm: "min-h-11 h-11 rounded-[10px] px-3.5 text-xs sm:min-h-8 sm:h-8 sm:px-3",
        lg: "min-h-11 h-11 rounded-[10px] px-5 text-[15px]",
        icon: "h-11 w-11 sm:h-10 sm:w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
