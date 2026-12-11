import { getAuthMe } from "@/lib/server/auth";
import { IconSparkles } from "@tabler/icons-react";
import { redirect } from "next/navigation";

export const instant = false;

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Prefer Express /api/auth/me (same as app shell) so this layout
  // does not open Mongo/mongoose during Next prerender.
  const user = await getAuthMe();
  if (user) {
    redirect("/documents");
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 py-10">
      <div className="flex w-full max-w-md flex-col items-center">
        <div className="mb-8 flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <IconSparkles className="h-5 w-5" stroke={1.75} />
          </div>
          <span className="text-2xl font-semibold">DocNest</span>
        </div>
        <div className="w-full rounded-2xl border border-sidebar-border bg-card p-8 shadow-sm">
          {children}
        </div>
      </div>
    </div>
  );
}