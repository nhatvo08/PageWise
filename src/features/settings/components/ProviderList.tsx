"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ProviderRow, ProviderTestResult } from "../types";
import { ProviderCard } from "./ProviderListParts";

interface ProviderListProps {
  providers: ProviderRow[];
  loading: boolean;
  testingKey: string | null;
  cloningId: string | null;
  testResult: ProviderTestResult | null;
  onTestChat: (id: string) => void;
  onTestEmbedding: (id: string) => void;
  onClone: (id: string) => void;
  onEdit: (provider: ProviderRow) => void;
  onDelete: (id: string) => void;
}

export function ProviderList({
  providers,
  loading,
  testingKey,
  cloningId,
  testResult,
  onTestChat,
  onTestEmbedding,
  onClone,
  onEdit,
  onDelete,
}: ProviderListProps) {
  const { t } = useApp();

  if (loading) {
    return (
      <div className="py-10 flex justify-center">
        <Loader2
          className="h-5 w-5 animate-spin"
          style={{ color: "var(--text-muted)" }}
        />
      </div>
    );
  }

  if (providers.length === 0) {
    return (
      <div
        className="rounded-xl border border-dashed p-8 text-center space-y-2"
        style={{ borderColor: "var(--border-strong)" }}
      >
        <Sparkles
          className="mx-auto h-7 w-7"
          style={{ color: "var(--text-muted)" }}
        />
        <p className="text-sm font-medium">{t("noProviderWarning")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {providers.map((p) => (
        <ProviderCard
          key={p.id}
          provider={p}
          testingKey={testingKey}
          cloningId={cloningId}
          testResult={testResult}
          onTestChat={onTestChat}
          onTestEmbedding={onTestEmbedding}
          onClone={onClone}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
