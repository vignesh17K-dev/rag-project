"use client";

import { cn } from "@/lib/utils";
import { IconX } from "@tabler/icons-react";
import { useEffect, useId, useRef } from "react";

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
};

export function Modal({ open, title, onClose, children, className }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, [onClose]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 z-50 m-auto w-[min(100%,32rem)] max-h-[90vh] overflow-auto rounded-xl border border-sidebar-border bg-card p-0 shadow-xl backdrop:bg-foreground/40 open:flex open:flex-col"
      aria-labelledby={titleId}
    >
      <div
        className={cn(
          "flex items-start justify-between border-b border-sidebar-border px-5 py-4",
          className
        )}
      >
        <h2 id={titleId} className="text-lg font-semibold text-foreground">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-muted hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Close"
        >
          <IconX className="h-5 w-5" stroke={1.75} />
        </button>
      </div>
      <div className="px-5 py-4">{children}</div>
    </dialog>
  );
}