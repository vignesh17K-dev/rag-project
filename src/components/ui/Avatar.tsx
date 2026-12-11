import { cn } from "@/lib/utils";

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

const sizeClasses = {
  sm: "h-8 w-8 text-xs",
  md: "h-9 w-9 text-sm",
  lg: "h-10 w-10 text-base",
} as const;

type Props = {
  name: string;
  size?: keyof typeof sizeClasses;
  className?: string;
};

export function Avatar({ name, size = "md", className }: Props) {
  const label = initialsFromName(name);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-nav-active-bg font-semibold text-primary",
        sizeClasses[size],
        className
      )}
      aria-hidden
    >
      {label}
    </span>
  );
}