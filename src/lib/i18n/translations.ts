import { viCommon } from "./locales/vi/common";
import { viExtensions } from "./locales/vi/extensions";
import { enExtensions } from "./locales/en/extensions";
import { viReader } from "./locales/vi/reader";
import { viChat } from "./locales/vi/chat";
import { viNotes } from "./locales/vi/notes";
import { viFlashcards } from "./locales/vi/flashcards";
import { viQuiz } from "./locales/vi/quiz";
import { viMindmap } from "./locales/vi/mindmap";
import { viSettings } from "./locales/vi/settings";
import { viCoach } from "./locales/vi/coach";
import { viCourses } from "./locales/vi/courses";
import { viDashboard } from "./locales/vi/dashboard";
import { viConcepts } from "./locales/vi/concepts";
import { viSandbox } from "./locales/vi/sandbox";
import { viHarness } from "./locales/vi/harness";
import { viSovereignty } from "./locales/vi/sovereignty";
import { viMemory } from "./locales/vi/memory";
import { viEpistemic } from "./locales/vi/epistemic";
import { viEfficacy } from "./locales/vi/efficacy";

import { enCommon } from "./locales/en/common";
import { enReader } from "./locales/en/reader";
import { enChat } from "./locales/en/chat";
import { enNotes } from "./locales/en/notes";
import { enFlashcards } from "./locales/en/flashcards";
import { enQuiz } from "./locales/en/quiz";
import { enMindmap } from "./locales/en/mindmap";
import { enSettings } from "./locales/en/settings";
import { enCoach } from "./locales/en/coach";
import { enCourses } from "./locales/en/courses";
import { enDashboard } from "./locales/en/dashboard";
import { enConcepts } from "./locales/en/concepts";
import { enSandbox } from "./locales/en/sandbox";
import { enHarness } from "./locales/en/harness";
import { enSovereignty } from "./locales/en/sovereignty";
import { enMemory } from "./locales/en/memory";
import { enEpistemic } from "./locales/en/epistemic";
import { enEfficacy } from "./locales/en/efficacy";

export const extensionTranslations = { vi: viExtensions, en: enExtensions };

export type Locale = "vi" | "en";

export const translations = {
  vi: {
    ...viCommon,
    ...viReader,
    ...viChat,
    ...viNotes,
    ...viFlashcards,
    ...viQuiz,
    ...viMindmap,
    ...viSettings,
    ...viCoach,
    ...viCourses,
    ...viDashboard,
    ...viConcepts,
    ...viSandbox,
    ...viHarness,
    ...viSovereignty,
    ...viMemory,
    ...viEpistemic,
    ...viEfficacy,
  },
  en: {
    ...enCommon,
    ...enReader,
    ...enChat,
    ...enNotes,
    ...enFlashcards,
    ...enQuiz,
    ...enMindmap,
    ...enSettings,
    ...enCoach,
    ...enCourses,
    ...enDashboard,
    ...enConcepts,
    ...enSandbox,
    ...enHarness,
    ...enSovereignty,
    ...enMemory,
    ...enEpistemic,
    ...enEfficacy,
  },
} as const;

export type TranslationKey = keyof typeof translations.vi;
