import { viCommon } from "./locales/vi/common";
import { viReader } from "./locales/vi/reader";
import { viChat } from "./locales/vi/chat";
import { viNotes } from "./locales/vi/notes";
import { viFlashcards } from "./locales/vi/flashcards";
import { viQuiz } from "./locales/vi/quiz";
import { viMindmap } from "./locales/vi/mindmap";
import { viSettings } from "./locales/vi/settings";

import { enCommon } from "./locales/en/common";
import { enReader } from "./locales/en/reader";
import { enChat } from "./locales/en/chat";
import { enNotes } from "./locales/en/notes";
import { enFlashcards } from "./locales/en/flashcards";
import { enQuiz } from "./locales/en/quiz";
import { enMindmap } from "./locales/en/mindmap";
import { enSettings } from "./locales/en/settings";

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
  },
} as const;

export type TranslationKey = keyof typeof translations.vi;
