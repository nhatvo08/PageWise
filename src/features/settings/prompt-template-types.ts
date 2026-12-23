/**
 * Client-safe Prompt Template Override catalog & variable interpolation helper.
 * Dynamically backed by `aiTaskRegistry` prompt descriptors so any new AI task
 * declaring a `promptTemplate` automatically supports overrides and preview.
 */

import { aiTaskRegistry, listAiTasksSorted } from "@/core";
import { ensureBuiltinAiTasksRegistered } from "./ai-tasks";

ensureBuiltinAiTasksRegistered();

export type BuiltinPromptTemplateTaskId =
  | "summary"
  | "flashcards"
  | "quiz"
  | "mindmap"
  | "studioAudio"
  | "studyCoach"
  | "noteAi";

export type PromptTemplateTaskId = BuiltinPromptTemplateTaskId | (string & {});

export interface PromptTemplateDescriptor {
  readonly id: PromptTemplateTaskId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly structuredOutput: boolean;
  readonly variables: readonly string[];
  readonly defaultTemplateVi: string;
  readonly defaultTemplateEn: string;
}

export const PROMPT_TEMPLATE_VARIABLES: readonly string[] = [
  "level",
  "style",
  "language",
  "preserveTerms",
  "customInstructions",
  "input",
];

export function listPromptTemplateDescriptors(): PromptTemplateDescriptor[] {
  ensureBuiltinAiTasksRegistered();
  return listAiTasksSorted()
    .filter((task) => Boolean(task.promptTemplate))
    .map((task) => ({
      id: task.id,
      labelVi: task.labelVi,
      labelEn: task.labelEn,
      descVi: task.descVi,
      descEn: task.descEn,
      structuredOutput: task.promptTemplate!.structuredOutput,
      variables: task.promptTemplate!.variables,
      defaultTemplateVi: task.promptTemplate!.defaultTemplateVi,
      defaultTemplateEn: task.promptTemplate!.defaultTemplateEn,
    }));
}

export const PROMPT_TEMPLATE_CATALOG: readonly PromptTemplateDescriptor[] =
  listPromptTemplateDescriptors();

export type PromptTemplateOverridesMap = Partial<Record<PromptTemplateTaskId, string>>;

export function parsePromptTemplateOverrides(
  raw: string | undefined
): PromptTemplateOverridesMap {
  ensureBuiltinAiTasksRegistered();
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: PromptTemplateOverridesMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      const task = aiTaskRegistry.get(key);
      if (!task?.promptTemplate || typeof val !== "string") continue;
      const trimmed = val.trim();
      if (trimmed) {
        out[key as PromptTemplateTaskId] = trimmed.slice(0, 6000);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function renderPromptTemplate(
  template: string,
  variables: Partial<Record<string, string>>
): string {
  return template
    .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
      return variables[key] ?? "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function getDefaultPromptTemplate(
  taskId: PromptTemplateTaskId,
  locale: "vi" | "en"
): string {
  ensureBuiltinAiTasksRegistered();
  const task = aiTaskRegistry.get(taskId);
  if (!task?.promptTemplate) return "";
  return locale === "vi"
    ? task.promptTemplate.defaultTemplateVi
    : task.promptTemplate.defaultTemplateEn;
}
