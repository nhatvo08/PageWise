/**
 * Built-in AI Task Registry bootstrap (client-safe).
 * Populates `aiTaskGroupRegistry` and `aiTaskRegistry` from `@/core`.
 *
 * New AI features or scaffolded tasks (`npm run scaffold:ai-task`) append
 * their descriptor import here so Settings, Zod validation, Search, Profiles,
 * and Runtime automatically stay in sync.
 */

import {
  aiTaskGroupRegistry,
  aiTaskRegistry,
  type AiTaskDescriptor,
} from "@/core";
import { BUILTIN_AI_TASK_GROUPS } from "./groups";
import { CHAT_AI_TASKS } from "./chat-tasks";
import { READER_AI_TASKS } from "./reader-tasks";
import { STUDY_AI_TASKS } from "./study-tasks";
import { COURSE_AI_TASKS } from "./course-tasks";
import { NOTES_AI_TASKS } from "./notes-tasks";
import { MEDIA_AI_TASKS } from "./media-tasks";
import { RAG_AI_TASKS } from "./rag-tasks";
import { EPISTEMIC_AI_TASKS } from "./epistemic-tasks";

export { aiTaskGroupRegistry, aiTaskRegistry } from "@/core";
export { BUILTIN_AI_TASK_GROUPS } from "./groups";
export {
  AI_TASK_PRESETS,
  presets,
  applyPreset,
  hasPresetSettings,
  recommendedSettings,
  getPresetPatchForTask,
  type AiTaskBehaviorPreset,
} from "./presets";

const builtins = [
  ...CHAT_AI_TASKS,
  ...READER_AI_TASKS,
  ...STUDY_AI_TASKS,
  ...COURSE_AI_TASKS,
  ...NOTES_AI_TASKS,
  ...MEDIA_AI_TASKS,
  ...RAG_AI_TASKS,
  ...EPISTEMIC_AI_TASKS,
];

export const BUILTIN_AI_TASKS: readonly AiTaskDescriptor[] = builtins;

let initialized = false;

export function ensureBuiltinAiTasksRegistered(): void {
  if (initialized) return;
  initialized = true;
  aiTaskGroupRegistry.registerMany(BUILTIN_AI_TASK_GROUPS);
  aiTaskRegistry.registerMany(BUILTIN_AI_TASKS);
}

/** Auto-register on import so client and server always share the same AI Task catalog. */
ensureBuiltinAiTasksRegistered();
