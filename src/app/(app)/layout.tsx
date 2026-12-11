import { AppSidebar } from "@/components/docnest/AppSidebar";
import { getAuthMe } from "@/lib/server/auth";
import { redirect } from "next/navigation";

export const instant = false;

export default async function AppShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getAuthMe();
  console.log(user);
  if (!user) {
    redirect("/sign-in");
  }

  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <AppSidebar user={user} />
      <div className="flex min-h-full min-w-0 flex-1 flex-col bg-background">
        {children}
      </div>
    </div>
  );
}