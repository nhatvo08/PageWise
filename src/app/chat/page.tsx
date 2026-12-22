import { StandaloneChatWorkspace } from "@/features/standalone-chat";

interface ChatPageProps {
  searchParams: Promise<{ session?: string; new?: string; architect?: string }>;
}

export default async function ChatPage({ searchParams }: ChatPageProps) {
  const params = await searchParams;
  const startNew = params?.new === "1";
  const initialSessionId =
    !startNew && typeof params?.session === "string" ? params.session : null;

  return (
    <StandaloneChatWorkspace
      initialSessionId={initialSessionId}
      startNew={startNew}
      architect={typeof params.architect === "string" && startNew ? params.architect.slice(0, 80) : undefined}
    />
  );
}
