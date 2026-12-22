// Multiple assistant replies can share a prompt, including on branched turns.
export function indexConversation(messages: readonly { role: string; content: string }[]) {
  let lastAssistant = -1;
  let prompt = "";
  const previousPrompts = messages.map((message, index) => {
    if (message.role === "user") prompt = message.content;
    if (message.role !== "assistant") return "";
    lastAssistant = index;
    return prompt;
  });
  return { previousPrompts, lastAssistant };
}
