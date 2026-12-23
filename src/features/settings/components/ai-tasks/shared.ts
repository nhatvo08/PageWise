import { getProviderModelForRole } from "@/lib/ai/provider-models";
import type { AiTaskDescriptor, AiTaskConfigOverride, TaskSource } from "@/core";
import type { ProviderRow } from "../../types";
export type Entry = AiTaskConfigOverride;
export interface Inspection {
  effectiveConfig: Entry;
  fieldSources: Record<string, TaskSource>;
  supportsVision: boolean | null;
  telemetry: { count: number; avgLatencyMs: number; errorRate: number; costUsd: number };
}
export interface Editor {
  task: AiTaskDescriptor;
  value: Entry;
  providers: ProviderRow[];
  update: (value: Entry) => void;
  resolved?: Inspection;
}
export type Scope = "global" | "course" | "document";
export const input =
  "w-full min-w-0 rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-2 text-[13px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/15";
export const button =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-subtle px-2.5 py-2 text-xs font-medium hover:bg-bg-secondary disabled:opacity-50";
export const grid = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,175px),1fr))] gap-3";
export function compatible(p: ProviderRow, task: AiTaskDescriptor) {
  return task.kind !== "embedding" || p.providerType !== "anthropic";
}
export function roleProvider(task: AiTaskDescriptor, providers: ProviderRow[]) {
  const byRole = providers.find((p) =>
    task.defaultRole === "embedding"
      ? p.isDefaultEmbedding
      : task.defaultRole === "vision"
        ? p.isDefaultVision
        : task.defaultRole === "fast"
          ? p.isDefaultFast
          : p.isDefaultChat,
  );
  return (
    byRole ?? (task.kind === "embedding" ? undefined : (providers.find((p) => p.isDefaultChat) ?? providers[0]))
  );
}

export function taskModel(task: AiTaskDescriptor, providers: ProviderRow[], config: Entry) {
  const specific = providers.find((p) => p.id === config.providerId);
  const provider = specific ?? roleProvider(task, providers);
  const role = task.defaultRole;
  const fallbackChat = !specific && ((role === "fast" && !provider?.isDefaultFast) ||
    (role === "vision" && !provider?.isDefaultVision));
  const model = config.model?.trim() || (provider && getProviderModelForRole(
    provider.models,
    fallbackChat ? "chat" : role,
    role === "embedding" ? provider.embeddingModel : provider.model,
  ));
  return { provider, model };
}
