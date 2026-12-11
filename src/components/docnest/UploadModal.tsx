"use client";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import { IconFileText, IconUpload, IconX } from "@tabler/icons-react";
import { useRef, useState } from "react";

const MAX_BYTES = 10 * 1024 * 1024;

type Props = {
  open: boolean;
  title: string;
  description?: string;
  mode?: "upload" | "replace";
  onClose: () => void;
  onUpload: (files: File[]) => Promise<void>;
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileKey(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

export function UploadModal({
  open,
  title,
  description,
  mode = "upload",
  onClose,
  onUpload,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const multiple = mode === "upload";

  function close() {
    setFiles([]);
    setError(null);
    setDragOver(false);
    setLoading(false);
    onClose();
  }

  function validate(next: File): string | null {
    const name = next.name.toLowerCase();
    if (next.size > MAX_BYTES) return `${next.name}: must be 10 MB or smaller.`;
    if (
      !name.endsWith(".pdf") &&
      !name.endsWith(".txt") &&
      !name.endsWith(".md") &&
      !name.endsWith(".csv") &&
      !name.endsWith(".docx")
    ) {
      return `${next.name}: only PDF, TXT, MD, CSV, and DOCX are supported.`;
    }
    return null;
  }

  function addFiles(incoming: FileList | File[]) {
    const list = Array.from(incoming);
    const toAdd: File[] = [];
    for (const file of list) {
      const message = validate(file);
      if (message) {
        setError(message);
        return;
      }
      const key = fileKey(file);
      if (
        !files.some((f) => fileKey(f) === key) &&
        !toAdd.some((f) => fileKey(f) === key)
      ) {
        toAdd.push(file);
      }
    }
    if (toAdd.length === 0) return;
    setError(null);
    if (multiple) {
      setFiles((prev) => [...prev, ...toAdd]);
    } else {
      setFiles([toAdd[0]]);
    }
  }

  function removeFile(target: File) {
    const key = fileKey(target);
    setFiles((prev) => prev.filter((f) => fileKey(f) !== key));
  }

  async function submit() {
    if (files.length === 0) {
      setError("Choose at least one PDF, TXT, MD, CSV, or DOCX file.");
      return;
    }
    setLoading(true);
    try {
      await onUpload(files);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} title={title} onClose={close}>
      {description ? (
        <p className="mb-4 text-sm text-muted">{description}</p>
      ) : null}
      <div
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
          dragOver ? "border-primary bg-nav-active-bg" : "border-sidebar-border"
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            addFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
      >
        <IconUpload className="mb-2 h-8 w-8 text-primary" stroke={1.5} />
        <p className="text-sm text-foreground">
          Drag and drop{" "}
          {multiple
            ? "PDF, TXT, MD, CSV, or DOCX files"
            : "a PDF, TXT, MD, CSV, or DOCX file"}{" "}
          here
        </p>
        <p className="mt-1 text-xs text-muted">or click to choose a file</p>
        <p className="mt-2 text-xs text-muted">Max size 10 MB per file</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.txt,.md,.csv,.docx,application/pdf,text/plain,text/markdown,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        multiple={multiple}
        onChange={(e) => {
          if (e.target.files?.length) {
            addFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {files.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {files.map((file) => (
            <li
              key={fileKey(file)}
              className="flex items-center gap-3 rounded-lg border border-sidebar-border bg-chip-bg px-3 py-2"
            >
              <IconFileText className="h-4 w-4 shrink-0 text-primary" stroke={1.75} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted">{formatSize(file.size)}</p>
              </div>
              <button
                type="button"
                className="rounded p-1 text-muted hover:bg-card hover:text-foreground"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile(file);
                }}
                aria-label={`Remove ${file.name}`}
              >
                <IconX className="h-4 w-4" stroke={1.75} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button type="button" onClick={submit} loading={loading}>
          Upload
        </Button>
      </div>
    </Modal>
  );
}