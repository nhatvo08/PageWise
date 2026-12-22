import { z } from "zod";
import {
  AI_PARAM_LIMITS,
  aiProviderOptionsPatchSchema,
  aiProviderOptionsSchema,
} from "@/lib/ai/provider-options";
import { isValidProviderKey } from "@/lib/ai/provider-key";
import { providerModelsSchema } from "@/lib/ai/provider-models";

function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (process.env.PAGEWISE_DATABASE_URL || process.env.PAGEWISE_PUBLIC === "1") {
      const allowed = new Set([
        "api.openai.com", "api.anthropic.com", "generativelanguage.googleapis.com",
        "openrouter.ai", "api.deepseek.com", "api.groq.com", "api.x.ai",
        ...(process.env.PAGEWISE_PROVIDER_HOSTS || "").split(",").map(host => host.trim().toLowerCase()),
      ]);
      return parsed.protocol === "https:" && !parsed.username && !parsed.password &&
        allowed.has(parsed.host);
    }
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const providerTypeSchema = z.enum([
  "openai-compatible",
  "openai",
  "google",
  "anthropic",
]);

const optionalProviderKeySchema = z
  .string()
  .trim()
  .max(64)
  .refine((value) => !value || isValidProviderKey(value), {
    message:
      "Provider ID must start with a lowercase letter and contain only lowercase letters, numbers, '-' or '_'.",
  });

const optionalHttpUrlSchema = z
  .string()
  .max(500)
  .refine((value) => !value.trim() || isValidHttpUrl(value.trim()), {
    message: "Invalid or disallowed provider URL",
  });

export const createProviderSchema = z.object({
  providerKey: optionalProviderKeySchema.optional(),
  name: z.string().trim().min(1).max(100),
  providerType: providerTypeSchema,
  baseUrl: optionalHttpUrlSchema.optional().default(""),
  apiKey: z.string().max(500).optional().default(""),
  model: z.string().trim().min(1).max(200).optional(),
  models: providerModelsSchema.optional(),
  embeddingModel: z.string().max(200).optional().default(""),
  temperature: z.number().min(0).max(2).optional().default(0.4),
  maxTokens: z
    .number()
    .int()
    .min(AI_PARAM_LIMITS.MIN_MAX_TOKENS)
    .max(AI_PARAM_LIMITS.MAX_MAX_TOKENS)
    .optional()
    .default(2048),
  isDefaultChat: z.boolean().optional().default(false),
  isDefaultFast: z.boolean().optional().default(false),
  isDefaultEmbedding: z.boolean().optional().default(false),
  isDefaultVision: z.boolean().optional().default(false),
  options: aiProviderOptionsSchema.partial().optional(),
});

export const updateProviderSchema = z.object({
  providerKey: optionalProviderKeySchema.optional(),
  name: z.string().trim().min(1).max(100).optional(),
  providerType: providerTypeSchema.optional(),
  baseUrl: optionalHttpUrlSchema.optional(),
  apiKey: z.string().max(500).optional(),
  clearApiKey: z.boolean().optional(),
  model: z.string().trim().min(1).max(200).optional(),
  models: providerModelsSchema.optional(),
  embeddingModel: z.string().max(200).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z
    .number()
    .int()
    .min(AI_PARAM_LIMITS.MIN_MAX_TOKENS)
    .max(AI_PARAM_LIMITS.MAX_MAX_TOKENS)
    .optional(),
  isDefaultChat: z.boolean().optional(),
  isDefaultFast: z.boolean().optional(),
  isDefaultEmbedding: z.boolean().optional(),
  isDefaultVision: z.boolean().optional(),
  options: aiProviderOptionsPatchSchema.optional(),
});

export const cloneProviderSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  model: z.string().trim().min(1).max(200).optional(),
});

export const testProviderSchema = z.object({
  providerId: z.string().optional(),
  name: z.string().optional(),
  providerType: providerTypeSchema.optional(),
  baseUrl: optionalHttpUrlSchema.optional(),
  apiKey: z.string().optional(),
  clearApiKey: z.boolean().optional(),
  model: z.string().optional(),
  embeddingModel: z.string().optional(),
  options: aiProviderOptionsPatchSchema.optional(),
  testEmbedding: z.boolean().optional(),
});

export const discoverModelsSchema = z.object({
  providerId: z.string().optional(),
  providerType: providerTypeSchema.optional(),
  baseUrl: optionalHttpUrlSchema.optional(),
  apiKey: z.string().optional(),
  clearApiKey: z.boolean().optional(),
  options: aiProviderOptionsPatchSchema.optional(),
});

export type CreateProviderInput = z.infer<typeof createProviderSchema>;
export type UpdateProviderInput = z.infer<typeof updateProviderSchema>;
export type CloneProviderInput = z.infer<typeof cloneProviderSchema>;
export type TestProviderInput = z.infer<typeof testProviderSchema>;
export type DiscoverModelsInput = z.infer<typeof discoverModelsSchema>;
