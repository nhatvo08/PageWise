import { z } from "zod";
import { chatRuntimeOptionsSchema } from "@/features/chat";

export const workspaceRefSchema = z.object({
  kind: z.enum(["document", "note", "course"]),
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(260),
  subtitle: z.string().max(200).optional(),
});

export const standaloneRuntimeOptionsSchema = chatRuntimeOptionsSchema.extend({
  workspaceTools: z.boolean().optional(),
});

export const standaloneAttachmentSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(260),
  mediaType: z.string().min(1).max(120),
  size: z.number().int().min(0).max(25 * 1024 * 1024),
  url: z.string().min(1).max(500),
  kind: z.enum(["image", "pdf", "audio", "document"]),
});

export const createStandaloneSessionSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  projectId: z.string().min(1).max(120).nullable().optional(),
  assistantId: z.string().min(1).max(120).nullable().optional(),
  providerId: z.string().min(1).max(120).nullable().optional(),
  customSystemPrompt: z.string().max(4000).optional(),
  settings: standaloneRuntimeOptionsSchema.optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const updateStandaloneSessionSchema = z
  .object({
    sessionId: z.string().min(1),
    title: z.string().trim().min(1).max(200).optional(),
    projectId: z.string().min(1).max(120).nullable().optional(),
    assistantId: z.string().min(1).max(120).nullable().optional(),
    providerId: z.string().min(1).max(120).nullable().optional(),
    isPinned: z.boolean().optional(),
    customSystemPrompt: z.string().max(4000).optional(),
    settings: standaloneRuntimeOptionsSchema.optional(),
    activeBranchMessageId: z.string().min(1).optional(),
  })
  .refine(
    (v) =>
      v.title !== undefined ||
      v.projectId !== undefined ||
      v.assistantId !== undefined ||
      v.providerId !== undefined ||
      v.isPinned !== undefined ||
      v.customSystemPrompt !== undefined ||
      v.settings !== undefined ||
      v.activeBranchMessageId !== undefined,
    { message: "At least one updatable field must be provided" }
  );

export const standaloneStreamRequestSchema = z.object({
  sessionId: z.string().min(1),
  message: z.string().trim().min(1).max(64_000),
  providerId: z.string().max(120).optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  runtimeOptions: standaloneRuntimeOptionsSchema.optional(),
  customSystemPrompt: z.string().max(4000).optional(),
  workspaceRefs: z.array(workspaceRefSchema).max(10).optional(),
  attachments: z.array(standaloneAttachmentSchema).max(6).optional(),
  imageDataUrl: z.string().min(32).max(6_000_000).optional(),
  regenerate: z.boolean().optional().default(false),
  editMessageId: z.string().min(1).optional(),
  // Compare mode fields
  compareGroupId: z.string().min(1).max(120).optional(),
  compareSlot: z.enum(["A", "B"]).optional(),
  existingUserMessageId: z.string().min(1).max(120).optional(),
}).refine((input) => {
  const compare = [input.compareGroupId, input.compareSlot, input.existingUserMessageId];
  if (compare.some(Boolean)) return compare.every(Boolean) && !input.editMessageId && !input.regenerate;
  return !(input.editMessageId && input.regenerate);
}, { message: "Invalid combination of comparison, edit or regeneration fields" });

export const prepareCompareTurnSchema = z.object({
  sessionId: z.string().min(1),
  message: z.string().trim().min(1).max(64_000),
  attachments: z.array(standaloneAttachmentSchema).max(6).optional(),
  imageDataUrl: z.string().min(32).max(6_000_000).optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional().default(""),
  icon: z.string().max(40).optional().default("folder"),
  color: z.string().max(32).optional().default(""),
  systemPrompt: z.string().max(4000).optional().default(""),
  pinnedRefs: z.array(workspaceRefSchema).max(12).optional().default([]),
  defaultProviderId: z.string().max(120).nullable().optional().default(null),
});

export const updateProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  icon: z.string().max(40).optional(),
  color: z.string().max(32).optional(),
  systemPrompt: z.string().max(4000).optional(),
  pinnedRefs: z.array(workspaceRefSchema).max(12).optional(),
  defaultProviderId: z.string().max(120).nullable().optional(),
});

export const createAssistantSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional().default(""),
  icon: z.string().max(40).optional().default("sparkles"),
  systemPrompt: z.string().max(6000).optional().default(""),
  defaultProviderId: z.string().max(120).nullable().optional().default(null),
  defaultRuntime: standaloneRuntimeOptionsSchema.optional().default({}),
  starterPrompts: z.array(z.string().trim().min(1).max(300)).max(6).optional().default([]),
});

export const updateAssistantSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  icon: z.string().max(40).optional(),
  systemPrompt: z.string().max(6000).optional(),
  defaultProviderId: z.string().max(120).nullable().optional(),
  defaultRuntime: standaloneRuntimeOptionsSchema.optional(),
  starterPrompts: z.array(z.string().trim().min(1).max(300)).max(6).optional(),
});

export type CreateStandaloneSessionInput = z.infer<typeof createStandaloneSessionSchema>;
export type UpdateStandaloneSessionInput = z.infer<typeof updateStandaloneSessionSchema>;
export type StandaloneStreamRequestInput = z.infer<typeof standaloneStreamRequestSchema>;
export type PrepareCompareTurnInput = z.infer<typeof prepareCompareTurnSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateAssistantInput = z.infer<typeof createAssistantSchema>;
export type UpdateAssistantInput = z.infer<typeof updateAssistantSchema>;
