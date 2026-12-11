"use client";

import { ChatView } from "@/components/docnest/ChatView";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";

function NewChatPageInner() {
  const searchParams = useSearchParams();
  const initialDocumentIds = useMemo(() => {
    const raw = searchParams.get("documentIds") ?? "";
    return raw
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  }, [searchParams]);

  return <ChatView initialDocumentIds={initialDocumentIds} />;
}

export default function NewChatPage() {
  return (
    <Suspense
      fallback={
        <main className="px-6 py-8 lg:px-10">
          <p className="text-sm text-muted">Loading…</p>
        </main>
      }
    >
      <NewChatPageInner />
    </Suspense>
  );
}
