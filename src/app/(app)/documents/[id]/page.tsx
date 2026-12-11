import { DocumentViewer } from "@/components/docnest/DocumentViewer";
import { getAuthMe } from "@/lib/server/auth";
import { redirect } from "next/navigation";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

export default async function DocumentDetailPage({ params }: Props) {
  const user = await getAuthMe();
  if (!user) {
    redirect("/sign-in");
  }
  const { id } = await params;
  return <DocumentViewer documentId={id} />;
}