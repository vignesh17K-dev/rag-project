import { DocumentViewer } from "@/components/docnest/DocumentViewer";
import { getCurrentUser } from "@/lib/server/auth";
import { redirect } from "next/navigation";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

export default async function DocumentDetailPage({ params }: Props) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  const { id } = await params;
  return <DocumentViewer documentId={id} />;
}