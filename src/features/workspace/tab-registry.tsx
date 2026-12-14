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

export const LazyNotesPanel = dynamic(
  () => import("@/components/studio/NotesPanel").then((m) => m.NotesPanel),
  { ssr: false, loading: TabLoader }
);

export const LazyFlashcardsPanel = dynamic(
  () =>
    import("@/components/studio/FlashcardsPanel").then(
      (m) => m.FlashcardsPanel
    ),
  { ssr: false, loading: TabLoader }
);

export const LazyQuizPanel = dynamic(
  () => import("@/components/studio/QuizPanel").then((m) => m.QuizPanel),
  { ssr: false, loading: TabLoader }
);

export const LazyMindmapPanel = dynamic(
  () => import("@/components/studio/MindmapPanel").then((m) => m.MindmapPanel),
  { ssr: false, loading: TabLoader }
);

export const LazyStudyCoachPanel = dynamic(
  () =>
    import("@/components/studio/StudyCoachPanel").then(
      (m) => m.StudyCoachPanel
    ),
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
