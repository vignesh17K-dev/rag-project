import type { DocumentStatus } from "@/lib/api/types";

export function isSelectableForChat(status: DocumentStatus): boolean {
  return (
    status === "ready" ||
    status === "processing" ||
    status === "updating"
  );
}