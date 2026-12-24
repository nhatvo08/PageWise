"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Loader2, MessageSquareText } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getEffectiveKeybindings, matchesShortcut, usePreferences } from "@/features/settings";

const QuickChatDrawerBody = dynamic(
  () => import("./QuickChatDrawerBody").then(m => m.QuickChatDrawerBody),
  { ssr: false, loading: () => (
    <div role="status" className="fixed bottom-4 right-4 z-40 rounded-full bg-bg-elevated p-3 shadow-lg">
      <Loader2 className="size-5 animate-spin text-accent" />
    </div>
  ) }
);

export function QuickChatLauncher() {
  const pathname = usePathname();
  const { locale } = useApp();
  const [open, setOpen] = useState(false);

  const { showQuickChat, quickChatSide, keybindingsMap } = usePreferences();
  const shortcut = getEffectiveKeybindings(keybindingsMap).toggleQuickChat;
  const caption = (locale === "vi" ? "Mở nhanh AI Chat" : "Quick AI Chat") + " (" + shortcut + ")";
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesShortcut(e, shortcut)) {
        if (pathname?.startsWith("/chat")) return;
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname, shortcut]);

  // Never show floating launcher on /chat or marketing /landing
  if (pathname?.startsWith("/chat") || pathname?.startsWith("/landing")) return null;
  const hideButton = pathname?.startsWith("/reader/") || pathname === "/flashcards/review";
  const bottom = pathname === "/notes" ? "bottom-9" : "bottom-4";

  return (
    <>
      {showQuickChat && !open && !hideButton && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={caption}
          className={`fixed ${bottom} ${quickChatSide === "left" ? "left-4" : "right-4"} z-40 inline-flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg ring-1 ring-black/5 transition-all duration-150 hover:scale-105 hover:bg-accent-hover cursor-pointer`}
          title={caption}
        >
          <MessageSquareText className="h-4.5 w-4.5" />
        </button>
      )}

      {open && (
        <QuickChatDrawerBody
          locale={locale}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
