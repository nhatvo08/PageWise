"use client";

import { Database, Eye, MessageSquare, Zap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  getProviderModelForRole,
  type ProviderModelRole,
} from "@/lib/ai/provider-models";
import type { ProviderRow } from "../types";

interface AiStatusOverviewBarProps {
  providers: ProviderRow[];
  onSelectAiTab: () => void;
}

function roleModel(p: ProviderRow, role: ProviderModelRole): string {
  return getProviderModelForRole(
    p.models,
    role,
    role === "embedding" ? p.embeddingModel : p.model
  );
}

export function AiStatusOverviewBar({
  providers,
  onSelectAiTab,
}: AiStatusOverviewBarProps) {
  const { t } = useApp();

  const chatProvider =
    providers.find((p) => p.isDefaultChat) ?? providers[0] ?? null;
  const fastProvider =
    providers.find((p) => p.isDefaultFast) ?? chatProvider;
  const visionProvider =
    providers.find((p) => p.isDefaultVision) ?? chatProvider;
  const embedProvider =
    providers.find(
      (p) =>
        p.isDefaultEmbedding &&
        p.providerType !== "anthropic" &&
        Boolean(p.embeddingModel)
    ) ?? null;

  const isFastFallback =
    Boolean(fastProvider) && !providers.some((p) => p.isDefaultFast);
  const isVisionFallback =
    Boolean(visionProvider) && !providers.some((p) => p.isDefaultVision);

  const items = [
    {
      key: "chat",
      icon: MessageSquare,
      label: t("roleChat"),
      value: chatProvider
        ? roleModel(chatProvider, "chat")
        : t("roleUnconfigured"),
      sub: chatProvider ? chatProvider.name : undefined,
      active: Boolean(chatProvider),
      fallback: false,
    },
    {
      key: "fast",
      icon: Zap,
      label: t("roleFast"),
      value: fastProvider
        ? roleModel(fastProvider, "fast")
        : t("roleUnconfigured"),
      sub: isFastFallback
        ? t("roleFallbackChat")
        : fastProvider
          ? fastProvider.name
          : undefined,
      active: Boolean(fastProvider),
      fallback: isFastFallback,
    },
    {
      key: "vision",
      icon: Eye,
      label: t("roleVision"),
      value: visionProvider
        ? roleModel(visionProvider, "vision")
        : t("roleUnconfigured"),
      sub: isVisionFallback
        ? t("roleFallbackChat")
        : visionProvider
          ? visionProvider.name
          : undefined,
      active: Boolean(visionProvider),
      fallback: isVisionFallback,
    },
    {
      key: "embed",
      icon: Database,
      label: t("roleEmbedding"),
      value: embedProvider
        ? roleModel(embedProvider, "embedding")
        : t("roleUnconfigured"),
      sub: embedProvider ? embedProvider.name : "FTS5",
      active: Boolean(embedProvider),
      fallback: false,
    },
  ];

  return (
    <div
      className="rounded-xl border p-3.5 sm:p-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={onSelectAiTab}
              className="text-left rounded-lg border px-3 py-2.5 transition-colors hover:opacity-90 cursor-pointer min-w-0"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: item.active
                  ? "var(--border-strong)"
                  : "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{
                      color: item.active
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: item.active
                      ? item.fallback
                        ? "#d97706"
                        : "var(--accent)"
                      : "var(--border-strong)",
                  }}
                />
              </div>
              <div
                className="mt-1 text-xs font-mono font-medium truncate"
                style={{
                  color: item.active
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
                }}
                title={item.value}
              >
                {item.value}
              </div>
              {item.sub && (
                <div
                  className="mt-0.5 text-[11px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {item.sub}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
