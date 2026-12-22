import { z } from "zod";

export const settingOverrideScopeSchema = z.enum(["course", "document"]);

export const upsertOverrideSchema = z.object({
  scope: settingOverrideScopeSchema,
  scopeId: z.string().trim().min(1).max(200),
  key: z.string().trim().min(1).max(120),
  value: z.union([z.string(), z.number(), z.boolean()]),
});

export const deleteOverrideSchema = z.object({
  scope: settingOverrideScopeSchema,
  scopeId: z.string().trim().min(1).max(200),
  key: z.string().trim().min(1).max(120),
});

export const createSettingsProfileSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).optional().default(""),
  icon: z.string().trim().max(32).optional().default("sliders"),
  /** Optional explicit snapshot; when omitted, captures current global app_settings. */
  settings: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const updateSettingsProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  icon: z.string().trim().max(32).optional(),
  settings: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  captureCurrent: z.boolean().optional(),
});

export const importSettingsJsonSchema = z.object({
  settings: z.record(z.string(), z.unknown()),
  mode: z.enum(["merge", "replace"]).optional().default("merge"),
});

export type SettingOverrideScope = z.infer<typeof settingOverrideScopeSchema>;
export type UpsertOverrideInput = z.infer<typeof upsertOverrideSchema>;
export type CreateSettingsProfileInput = z.infer<typeof createSettingsProfileSchema>;
export type UpdateSettingsProfileInput = z.infer<typeof updateSettingsProfileSchema>;
export type ImportSettingsJsonInput = z.infer<typeof importSettingsJsonSchema>;
