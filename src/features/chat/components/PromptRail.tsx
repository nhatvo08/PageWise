"use client";

import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { Bookmark } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import type { ChatMessageItem } from "../schemas";

const VISIBLE_PROMPTS = 9;

interface Props {
  prompts: ChatMessageItem[];
  marked: ReadonlySet<string>;
  locale: Locale;
  scrollRef: RefObject<HTMLDivElement | null>;
  stickToBottomRef: RefObject<boolean>;
}

// The assistant's streaming text changes much more often than the list of prompts.
export const PromptRail = memo(function PromptRail({
  prompts, marked, locale, scrollRef, stickToBottomRef,
}: Props) {
  const t = translations[locale];
  const rail = useRef<HTMLDivElement>(null);
  const anchors = useRef<HTMLElement[]>([]);
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const bottomTarget = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    // Touch screens have no hover exit, and tapping outside needn't move focus.
    function dismiss(event: PointerEvent) {
      if (!rail.current?.parentElement?.contains(event.target as Node)) setExpanded(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);

  useEffect(() => {
    const view = scrollRef.current;
    if (!view) return;
    const nodes = Array.from(view.querySelectorAll<HTMLElement>("[data-chat-prompt]"));
    anchors.current = nodes;
    let rafId = 0;
    function update() {
      rafId = 0;
      if (!view || !nodes.length) return;
      // Several short turns can share the last scroll position.
      if (view.scrollHeight - view.scrollTop - view.clientHeight <= 1) {
        const target = bottomTarget.current;
        setActive(target && nodes.includes(target) ? nodes.indexOf(target) : nodes.length - 1);
        return;
      }
      bottomTarget.current = null;
      const line = view.getBoundingClientRect().top + Math.min(view.clientHeight * 0.25, 100);
      let low = 0;
      let high = nodes.length - 1;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (nodes[middle].getBoundingClientRect().top <= line) low = middle;
        else high = middle - 1;
      }
      setActive(low);
    }
    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(update);
    };
    update();
    view.addEventListener("scroll", scheduleUpdate, { passive: true });
    const resize = new ResizeObserver(scheduleUpdate);
    resize.observe(view);
    if (view.firstElementChild) resize.observe(view.firstElementChild);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      view.removeEventListener("scroll", scheduleUpdate);
      resize.disconnect();
    };
  }, [prompts, scrollRef]);

  useEffect(() => {
    const strip = rail.current;
    const button = strip?.children[active] as HTMLElement | undefined;
    if (!strip || !button) return;
    const revealActive = () => {
      const top = button.offsetTop;
      if (top < strip.scrollTop || top + button.offsetHeight > strip.scrollTop + strip.clientHeight) {
        strip.scrollTop = top - (strip.clientHeight - button.offsetHeight) / 2;
      }
    };
    revealActive();
    // Keep the same row under the pointer when the panel opens.
    let height = strip.clientHeight;
    const resize = new ResizeObserver(() => {
      if (strip.clientHeight === height) return;
      height = strip.clientHeight;
      revealActive();
    });
    resize.observe(strip);
    return () => resize.disconnect();
  }, [active, prompts]);

  function jump(index: number) {
    const view = scrollRef.current;
    const target = anchors.current[index];
    if (!view || !target) return;
    const top = target.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop - 16;
    bottomTarget.current = top >= view.scrollHeight - view.clientHeight - 1 || view.scrollHeight <= view.clientHeight
      ? target : null;
    view.scrollTo({ top, behavior: "instant" });
    stickToBottomRef.current = index === prompts.length - 1 && bottomTarget.current !== null;
    setActive(index);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      target.firstElementChild?.animate(
        [{ boxShadow: "0 0 0 2px var(--accent)" }, { boxShadow: "0 0 0 2px transparent" }],
        { duration: 850, easing: "ease-out" }
      );
    }
  }

  return (
    <nav
      aria-label={t.chatPromptNavigation}
      className={`absolute left-1 top-1/2 z-10 flex max-h-[calc(100%-1rem)] -translate-y-1/2 flex-col rounded-2xl py-4 [--prompt-step:2.125rem] pointer-coarse:[--prompt-step:2.75rem] motion-safe:transition-[background-color,box-shadow] ${
        expanded
          ? "w-[min(17rem,calc(100%-1rem))] bg-bg-elevated pr-1 shadow-xl ring-1 ring-border-subtle"
          : "w-7"
      }`}
      onPointerEnter={event => {
        if (event.pointerType !== "touch") setExpanded(true);
      }}
      onPointerLeave={event => {
        if (event.pointerType !== "touch" && !event.currentTarget.querySelector(":focus-visible")) {
          setExpanded(false);
        }
      }}
      onFocus={event => {
        if (event.target.matches(":focus-visible")) setExpanded(true);
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) {
          setExpanded(false);
        }
      }}
    >
      <div
        ref={rail}
        className={`relative min-h-0 overflow-x-hidden overflow-y-auto overscroll-y-contain ${
          expanded
            ? "pw-chat-scroll-subtle"
            : "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        }`}
        style={{ maxHeight: `calc(${VISIBLE_PROMPTS} * var(--prompt-step))` }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.stopPropagation();
            setExpanded(false);
            return;
          }
          const strip = event.currentTarget;
          const index = Array.prototype.indexOf.call(strip.children, event.target);
          const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: prompts.length - 1 }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          setExpanded(true);
          (strip.children[next] as HTMLButtonElement | undefined)?.focus();
        }}>
        {prompts.map((prompt, index) => {
          const { id } = prompt;
          const selected = active === index;
          const saved = marked.has(id);
          const text = prompt.content.trim() || prompt.attachments?.[0]?.name || t.chatPromptAttachment;
          const label = `${index + 1} · ${text.slice(0, 140)}${text.length > 140 ? "…" : ""}`;
          return (
            <button key={id} type="button" data-prompt-id={id} aria-current={selected ? "location" : undefined}
              aria-label={saved ? `${t.chatPromptMarked} · ${label}` : label}
              title={expanded ? text : undefined}
              tabIndex={selected ? 0 : -1}
              className={`group flex h-[var(--prompt-step)] w-full cursor-pointer items-center rounded-lg text-left text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
                expanded && selected
                  ? "bg-accent-soft font-medium text-accent"
                  : "text-text-secondary hover:bg-bg-hover hover:text-text-primary"
              }`}
              onClick={event => {
                // A tap on a collapsed tick previews the list before navigating.
                if (!expanded && event.detail > 0) {
                  setExpanded(true);
                  return;
                }
                jump(index);
                if (event.detail > 0) setExpanded(false);
              }}>
              <span className="flex w-7 shrink-0 justify-center">
                {saved ? (
                  <Bookmark className="size-3 text-accent" fill={selected ? "currentColor" : "none"} />
                ) : (
                  <span className={`h-0.5 rounded-full motion-safe:transition-[width,background-color] group-hover:bg-accent ${
                    selected ? "w-3.5 bg-accent" : "w-2 bg-text-muted/60 group-hover:w-3"
                  }`} />
                )}
              </span>
              {expanded && (
                <span className="truncate pl-1 pr-3 motion-safe:transition-[opacity,translate] motion-safe:duration-150 starting:-translate-x-1 starting:opacity-0">
                  {text}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}, (prev, next) =>
  prev.marked === next.marked && prev.locale === next.locale &&
  prev.scrollRef === next.scrollRef && prev.stickToBottomRef === next.stickToBottomRef &&
  prev.prompts.length === next.prompts.length && prev.prompts.every((prompt, i) => prompt === next.prompts[i])
);
