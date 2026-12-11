import { cn } from "@/lib/utils";
import type { DocumentStatus } from "@/lib/api/types";

const styles: Record<DocumentStatus, string> = {
  processing: "bg-status-processing-bg text-status-processing-text",
  ready: "bg-status-ready-bg text-status-ready-text",
  failed: "bg-status-failed-bg text-status-failed-text",
};

const labels: Record<DocumentStatus, string> = {
  processing: "Processing",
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