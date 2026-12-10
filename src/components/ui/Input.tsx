import { cn } from "@/lib/utils";
import type { InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  error?: boolean;
};

export function Input({ className, error, ...props }: Props) {
  return (
    <input
      className={cn(
        "w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        error ? "border-danger" : "border-sidebar-border",
        className
      )}
      {...props}
    />
  );
}