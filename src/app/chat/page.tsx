import { TopNav } from "@/components/layout/TopNav";
import { StandaloneChatWorkspace } from "@/features/standalone-chat";

interface ChatPageProps {
  searchParams: Promise<{ session?: string }>;
}

export default async function ChatPage({ searchParams }: ChatPageProps) {
  const params = await searchParams;
  const initialSessionId =
    typeof params?.session === "string" ? params.session : null;

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <TopNav />
      <StandaloneChatWorkspace initialSessionId={initialSessionId} />
    </div>
  );
}
