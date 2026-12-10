"use client";

import type { UserPublic } from "@/lib/api/types";
import { Avatar } from "@/components/ui/Avatar";
import { clearMockLoggedIn } from "@/lib/mock/auth-client";
import { cn } from "@/lib/utils";
import {
  IconFileDescription,
  IconLogout,
  IconMessageCircle,
  IconSparkles,
} from "@tabler/icons-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

export function AppSidebar({ user }: { user: UserPublic }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      clearMockLoggedIn();
      router.push("/sign-in");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const nav = [
    { href: "/documents", label: "Documents", icon: IconFileDescription },
    { href: "/chat", label: "Chats", icon: IconMessageCircle },
  ];

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-sidebar-border bg-sidebar md:w-64 md:border-b-0 md:border-r">
      <div className="flex items-center gap-2 border-b border-sidebar-border px-5 py-4 md:py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <IconSparkles className="h-5 w-5" stroke={1.75} />
        </div>
        <span className="text-lg font-semibold">DocNest</span>
      </div>
      <nav className="flex flex-1 flex-row gap-1 p-2 md:flex-col md:space-y-1 md:p-3">
        {nav.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-black transition-colors",
                active
                  ? "bg-violet-50 text-primary"
                  : "text-muted hover:bg-gray-50 hover:text-foreground"
              )}
            >
              <Icon className="h-6 w-6" stroke={1.75} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={user.name} size="md" />
          <p className="truncate text-sm font-medium text-foreground">
            {user.name}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          disabled={loggingOut}
          className="mt-3 inline-flex w-full text-black items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-gray-50 hover:text-foreground disabled:opacity-60"
        >
          <IconLogout className="h-6 w-6 text-black" stroke={1.75}  />
          {loggingOut ? "Signing out…" : "Logout"}
        </button>
      </div>
    </aside>
  );
}