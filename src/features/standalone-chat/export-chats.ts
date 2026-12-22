import { fetchStandaloneChatDataApi } from "./api";
import { downloadTextBlob } from "./hooks/standalone-chat-utils";

export async function exportAllChats(format: "json" | "md") {
  const data = await fetchStandaloneChatDataApi(true);
  const list = data.sessions ?? [];
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "json") {
    downloadTextBlob(
      JSON.stringify(data, null, 2),
      "application/json;charset=utf-8",
      `pagewise-chats-${stamp}.json`
    );
  } else {
    const md = list
      .map((s) => {
        const header = `# ${s.title}\n\n_${new Date(s.updatedAt).toLocaleString()}_\n`;
        const body = s.messages
          .map(
            (m) =>
              `### ${m.role === "user" ? "User" : "Assistant"}\n\n${m.content}`
          )
          .join("\n\n");
        return `${header}\n${body}`;
      })
      .join("\n\n---\n\n");
    downloadTextBlob(
      md || "# PageWise Chats\n",
      "text/markdown;charset=utf-8",
      `pagewise-chats-${stamp}.md`
    );
  }
  return list.length;
}
