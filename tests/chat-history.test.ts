import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ChatHistory } from "@/features/chat";

it.each([null, "session-1"])("renders chat %s without reading server storage", (sessionId) => {
  const getItem = vi.fn(() => null);
  vi.stubGlobal("localStorage", { getItem });
  try {
    const props: ComponentProps<typeof ChatHistory> = {
      sessionId,
      messages: [],
      locale: "vi",
      scrollRef: { current: null },
      stickToBottomRef: { current: true },
      onScroll: () => {},
      children: "Chat history",
    };
    const html = renderToStaticMarkup(createElement(ChatHistory, props));
    expect(html).toContain("Chat history");
    expect(getItem).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
