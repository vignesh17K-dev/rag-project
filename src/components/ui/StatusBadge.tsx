import { cn } from "@/lib/utils";
import type { DocumentStatus } from "@/lib/api/types";

const styles: Record<DocumentStatus, string> = {
  ready: "bg-[var(--status-ready-bg)] text-[var(--status-ready-text)]",
  failed: "bg-[var(--status-failed-bg)] text-[var(--status-failed-text)]",
};

const labels: Record<DocumentStatus, string> = {
  ready: "Ready",
  failed: "Failed",
};

export function StatusBadge({
  status,
  sublabel,
}: {
  status: DocumentStatus;
  sublabel?: string | null;
}) {
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span
        className={cn(
          "inline-flex w-fit rounded-full px-2.5 py-0.5 text-xs font-medium",
          styles[status]
        )}
      >
        {labels[status]}
      </span>
      {sublabel ? (
        <span className="text-xs text-muted">{sublabel}</span>
      ) : null}
    </span>
  );
}