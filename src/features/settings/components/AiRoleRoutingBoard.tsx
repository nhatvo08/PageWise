"use client";

import { AlertTriangle, Database, Eye, MessageSquare, Zap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getProviderModelForRole } from "@/lib/ai/provider-models";
import type { ProviderRow } from "../types";

interface AiRoleRoutingBoardProps {
  providers: ProviderRow[];
  onAssignRole: (
    role: "chat" | "fast" | "vision" | "embedding",
    providerId: string
  ) => void;
}

function isLikelyVisionCapable(p: ProviderRow): boolean {
  const override = p.options?.supportsVisionOverride;
  if (override === "enabled") return true;
  if (override === "disabled") return false;
  const m = getProviderModelForRole(
    p.models,
    "vision",
    p.model
  ).toLowerCase();
  if (p.providerType === "google") return m.includes("gemini");
  if (p.providerType === "anthropic") return m.includes("claude");
  return (
    m.includes("vision") ||
    m.includes("vl") ||
    m.includes("gpt-4") ||
    m.includes("gpt-5") ||
    m.includes("o1") ||
    m.includes("o3") ||
    m.includes("o4") ||
    m.includes("gemini") ||
    m.includes("claude") ||
    m.includes("llava") ||
    m.includes("pixtral") ||
    m.includes("gemma3") ||
    m.includes("gemma-3")
  );
}

export function AiRoleRoutingBoard({
  providers,
  onAssignRole,
}: AiRoleRoutingBoardProps) {
  const { t } = useApp();

  if (providers.length === 0) return null;

  const defaultChat = providers.find((p) => p.isDefaultChat) ?? providers[0];
  const defaultFast = providers.find((p) => p.isDefaultFast) ?? null;
  const defaultVision = providers.find((p) => p.isDefaultVision) ?? null;
  const defaultEmbedding =
    providers.find(
      (p) =>
        p.isDefaultEmbedding &&
        p.providerType !== "anthropic" &&
        Boolean(p.embeddingModel)
    ) ?? null;

  const embeddingCandidates = providers.filter(
    (p) => p.providerType !== "anthropic" && Boolean(p.embeddingModel.trim())
  );

  const effectiveVision = defaultVision ?? defaultChat;
  const visionWarning =
    Boolean(effectiveVision) && !isLikelyVisionCapable(effectiveVision);

  return (
    <section
      className="rounded-xl border p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div>
        <h3 className="text-sm font-semibold">{t("roleRoutingTitle")}</h3>
        <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
          {t("roleRoutingSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Default Chat */}
        <div
          className="rounded-lg border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <MessageSquare
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold">{t("roleChat")}</div>
              <div
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {t("roleChatDesc")}
              </div>
            </div>
          </div>
          <select
            value={defaultChat?.id ?? ""}
            onChange={(e) => onAssignRole("chat", e.target.value)}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({getProviderModelForRole(p.models, "chat", p.model)})
              </option>
            ))}
          </select>
        </div>

        {/* Fast AI */}
        <div
          className="rounded-lg border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 shrink-0" style={{ color: "#d97706" }} />
            <div className="min-w-0">
              <div className="text-xs font-semibold">{t("roleFast")}</div>
              <div
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {t("roleFastDesc")}
              </div>
            </div>
          </div>
          <select
            value={defaultFast?.id ?? ""}
            onChange={(e) => onAssignRole("fast", e.target.value)}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="">{t("roleFallbackChat")}</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({getProviderModelForRole(p.models, "fast", p.model)})
              </option>
            ))}
          </select>
        </div>

        {/* Vision & OCR */}
        <div
          className="rounded-lg border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <Eye
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold">{t("roleVision")}</div>
              <div
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {t("roleVisionDesc")}
              </div>
            </div>
          </div>
          <select
            value={defaultVision?.id ?? ""}
            onChange={(e) => onAssignRole("vision", e.target.value)}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="">{t("roleFallbackChat")}</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({getProviderModelForRole(p.models, "vision", p.model)})
                {isLikelyVisionCapable(p) ? " · Vision" : ""}
              </option>
            ))}
          </select>
          {visionWarning && (
            <p
              className="flex items-start gap-1.5 text-[11px]"
              style={{ color: "#d97706" }}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{t("roleVisionWarning")}</span>
            </p>
          )}
        </div>

        {/* Vector RAG Embedding */}
        <div
          className="rounded-lg border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <Database
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold">{t("roleEmbedding")}</div>
              <div
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {t("roleEmbeddingDesc")}
              </div>
            </div>
          </div>
          <select
            value={defaultEmbedding?.id ?? ""}
            disabled={embeddingCandidates.length === 0}
            onChange={(e) => onAssignRole("embedding", e.target.value)}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none disabled:opacity-60"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="">{t("roleDisabledOption")}</option>
            {embeddingCandidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (
                {getProviderModelForRole(
                  p.models,
                  "embedding",
                  p.embeddingModel
                )})
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
