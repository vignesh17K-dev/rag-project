import { getCurrentUser } from "@/lib/server/auth";
import { redirect } from "next/navigation";

export const instant = false;

export default async function HomePage() {
  const user = await getCurrentUser();
  redirect(user ? "/documents" : "/sign-in");
}