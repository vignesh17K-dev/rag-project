import { getAuthMe } from "@/lib/server/auth";
import { redirect } from "next/navigation";

export const instant = false;

export default async function HomePage() {
  const user = await getAuthMe();
  redirect(user ? "/documents" : "/sign-in");
}