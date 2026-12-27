"use client";

import dynamic from "next/dynamic";
import {
  MessageSquare,
  Highlighter,
  Layers,
  ClipboardCheck,
  Network,
  Target,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import type { StudioTab } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";

const TabLoader = () => (
  <div className="flex h-48 items-center justify-center">
    <Loader2
      className="h-5 w-5 animate-spin"
      style={{ color: "var(--accent)" }}
    />
  </div>
);

const loaders = {
  notes: () => import("@/features/notes").then(m => m.NotesPanel),
  flashcards: () => import("@/features/flashcards").then(m => m.FlashcardsPanel),
  quiz: () => import("@/features/quiz").then(m => m.QuizPanel),
  mindmap: () => import("@/features/mindmap").then(m => m.MindmapPanel),
  coach: () => import("@/features/coach").then(m => m.StudyCoachPanel),
};

export function warmStudioTab(tab: StudioTab) {
  if (tab !== "chat") void loaders[tab]().catch(() => { /* Retry on mount. */ });
}

export const LazyNotesPanel = dynamic(
  loaders.notes,
  { ssr: false, loading: TabLoader }
);

export const LazyFlashcardsPanel = dynamic(
  loaders.flashcards,
  { ssr: false, loading: TabLoader }
);

export const LazyQuizPanel = dynamic(
  loaders.quiz,
  { ssr: false, loading: TabLoader }
);

export const LazyMindmapPanel = dynamic(
  loaders.mindmap,
  { ssr: false, loading: TabLoader }
);

export const LazyStudyCoachPanel = dynamic(
  loaders.coach,
  { ssr: false, loading: TabLoader }
);

export interface StudioTabConfig {
  key: StudioTab;
  labelKey: TranslationKey;
  icon: LucideIcon;
}

export const STUDIO_TABS: readonly StudioTabConfig[] = [
  { key: "chat", labelKey: "tabChat", icon: MessageSquare },
  { key: "notes", labelKey: "tabNotes", icon: Highlighter },
  { key: "flashcards", labelKey: "tabFlashcards", icon: Layers },
  { key: "quiz", labelKey: "tabQuiz", icon: ClipboardCheck },
  { key: "mindmap", labelKey: "tabMindmap", icon: Network },
  { key: "coach", labelKey: "tabCoach", icon: Target },
] as const;

export const STUDY_CORE_TAB_KEYS: ReadonlySet<StudioTab> = new Set<StudioTab>([
  "chat",
  "quiz",
  "flashcards",
  "coach",
]);
