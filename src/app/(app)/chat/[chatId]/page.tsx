import { ChatView } from "@/components/docnest/ChatView";

export const instant = false;

type ChatDetailPageProps = {
  params: Promise<{ chatId: string }>;
};

export default async function ChatDetailPage({ params }: ChatDetailPageProps) {
  const { chatId } = await params;
  return <ChatView chatId={chatId} />;
}
