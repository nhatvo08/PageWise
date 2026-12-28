"use client";

import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Locale } from "@/lib/i18n/translations";
import type { ChatMessageItem } from "../schemas";
import { PromptRail } from "./PromptRail";

export const PromptMarks = createContext<{
  ids: ReadonlySet<string>;
  toggle: (id: string) => void;
} | null>(null);

interface Props {
  sessionId: string | null;
  messages: ChatMessageItem[];
  locale: Locale;
  scrollRef: RefObject<HTMLDivElement | null>;
  stickToBottomRef: RefObject<boolean>;
  onScroll: () => void;
  contentClassName?: string;
  children: ReactNode;
}

function readMarks(key: string) {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    if (Array.isArray(ids)) return new Set(ids.filter((id): id is string => typeof id === "string"));
  } catch { /* Storage may be unavailable. Keep navigation usable. */ }
  return new Set<string>();
}

export function ChatHistory(props: Props) {
  return <SessionHistory key={props.sessionId} {...props} />;
}

function SessionHistory({
  sessionId, messages, locale, scrollRef, stickToBottomRef, onScroll, contentClassName, children,
}: Props) {
  const storageKey = `pw_chat_marks_v1:${sessionId}`;
  const [ids, setIds] = useState(() => new Set<string>());
  useEffect(() => {
    if (!sessionId) return;
    setIds(readMarks(storageKey));
    function sync(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) setIds(readMarks(storageKey));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [sessionId, storageKey]);

  const marks = useMemo(() => ({
    ids,
    toggle(id: string) {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      setIds(next);
      try {
        if (next.size) window.localStorage.setItem(storageKey, JSON.stringify([...next]));
        else window.localStorage.removeItem(storageKey);
      } catch { /* Keep marks in memory when storage is disabled. */ }
    },
  }), [ids, storageKey]);

  const prompts = useMemo(() => messages.filter(m => m.role === "user"), [messages]);
  const showRail = prompts.length > 1;
  const savedScrollTopRef = useRef(0);
  const wasHiddenRef = useRef(false);

  // The composer, keyboard, images and code blocks can resize independently
  // of message text. Follow those changes only while the user is at the end,
  // and restore manual scroll position if the container was temporarily hidden.
  useLayoutEffect(() => {
    const view = scrollRef.current;
    if (!view) return;
    stickToBottomRef.current = true;
    savedScrollTopRef.current = 0;
    wasHiddenRef.current = false;
    const sync = () => {
      if (!view.clientHeight) {
        wasHiddenRef.current = true;
        return;
      }
      if (wasHiddenRef.current) {
        wasHiddenRef.current = false;
        if (stickToBottomRef.current) {
          view.scrollTop = view.scrollHeight;
        } else {
          view.scrollTop = savedScrollTopRef.current;
        }
      } else if (stickToBottomRef.current) {
        view.scrollTop = view.scrollHeight;
      }
      savedScrollTopRef.current = view.scrollTop;
      onScroll();
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(view);
    if (view.firstElementChild) observer.observe(view.firstElementChild, { box: "border-box" });
    return () => observer.disconnect();
  }, [scrollRef, stickToBottomRef, onScroll]);

  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (el) {
      if (el.clientHeight > 0) {
        savedScrollTopRef.current = el.scrollTop;
      }
      if (el.dataset.scrolling !== "true") {
        el.dataset.scrolling = "true";
      }
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = window.setTimeout(() => {
        delete el.dataset.scrolling;
        scrollTimerRef.current = null;
      }, 800);
    }
    onScroll();
  }, [onScroll, scrollRef]);

  return (
    <PromptMarks.Provider value={sessionId ? marks : null}>
      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} data-chat-history="" onScroll={handleScroll} className={`h-full overflow-y-auto pw-chat-scroll ${showRail ? "pl-4" : ""}`}>
          <div className={contentClassName ?? (messages.length ? "min-h-full" : "h-full")}>
            {children}
          </div>
        </div>
        {showRail && (
          <PromptRail prompts={prompts} marked={ids} locale={locale}
            scrollRef={scrollRef} stickToBottomRef={stickToBottomRef} />
        )}
      </div>
    </PromptMarks.Provider>
  );
}
