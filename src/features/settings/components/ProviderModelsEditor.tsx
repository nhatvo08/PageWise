"use client";

import { Check, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  addProviderModelToForm,
  getFormRoleModel,
  removeProviderModelFromForm,
  updateProviderModelInForm,
  validateProviderForm,
} from "../provider-form";
import type {
  DiscoveredModelOption,
  ProviderFormState,
} from "../types";

interface ProviderModelsEditorProps {
  form: ProviderFormState;
  discoveredModels: DiscoveredModelOption[];
  discoveringModels: boolean;
  discoverError: string | null;
  onChange: (next: ProviderFormState) => void;
  onDiscoverModels: () => void;
}

const ROLE_LABEL_KEYS = {
  chat: "roleChat",
  fast: "roleFast",
  vision: "roleVision",
  embedding: "roleEmbedding",
} as const;

export function ProviderModelsEditor({
  form,
  discoveredModels,
  discoveringModels,
  discoverError,
  onChange,
  onDiscoverModels,
}: ProviderModelsEditorProps) {
  const { t } = useApp();
  const validation = validateProviderForm(form);
  const addedIds = new Set(
    form.models.map((model) => model.id.trim()).filter(Boolean)
  );
  const primaryChatId = getFormRoleModel(form, "chat");

  const addDiscovered = (item: DiscoveredModelOption) => {
    if (addedIds.has(item.id)) return;
    onChange(
      addProviderModelToForm(form, {
        id: item.id,
        kind: item.kind,
      })
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">
            {t("modelsSectionTitle")}
          </h4>
          <p
            className="mt-0.5 text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            {t("modelsSectionHint")}
          </p>
        </div>
        <button
          type="button"
          onClick={onDiscoverModels}
          disabled={discoveringModels}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-opacity hover:opacity-80 disabled:opacity-50"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          {discoveringModels ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          <span>
            {discoveringModels
              ? t("fetchingModels")
              : t("fetchAvailableModelsBtn")}
          </span>
        </button>
      </div>

      {discoverError && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {discoverError}
        </p>
      )}

      {discoveredModels.length > 0 && (
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider border-b"
            style={{
              color: "var(--text-muted)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {t("availableModelsTitle")} ({discoveredModels.length})
          </div>
          <div className="max-h-52 overflow-y-auto divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {discoveredModels.map((item) => {
              const added = addedIds.has(item.id);
              return (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="flex items-center justify-between gap-2 px-3 py-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono truncate">{item.id}</div>
                    <div
                      className="text-[10px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {item.label !== item.id ? `${item.label} · ` : ""}
                      {item.kind === "embedding"
                        ? t("modelKindEmbedding")
                        : t("modelKindChat")}
                      {item.ownedBy ? ` · ${item.ownedBy}` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => addDiscovered(item)}
                    disabled={added}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50 disabled:cursor-default shrink-0"
                    style={{
                      backgroundColor: added
                        ? "var(--bg-secondary)"
                        : "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                      color: added ? "var(--text-muted)" : "var(--accent)",
                    }}
                  >
                    {added ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Plus className="h-3 w-3" />
                    )}
                    <span>
                      {added ? t("modelAlreadyAdded") : t("addModelAction")}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {form.models.length === 0 ? (
        <div
          className="rounded-xl border border-dashed px-3 py-3 text-xs"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--text-muted)",
          }}
        >
          {t("modelListEmptyHint")}
        </div>
      ) : (
        <div className="space-y-2">
          {form.models.map((model, index) => (
            <div
              key={index}
              className="rounded-xl border p-2.5 space-y-2"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2">
                <input
                  value={model.id}
                  onChange={(e) =>
                    onChange(
                      updateProviderModelInForm(form, index, {
                        id: e.target.value,
                      })
                    )
                  }
                  placeholder={t("modelIdPlaceholder")}
                  aria-label={`Model ID ${index + 1}`}
                  className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <select
                  value={model.kind}
                  onChange={(e) =>
                    onChange(
                      updateProviderModelInForm(form, index, {
                        kind:
                          e.target.value === "embedding"
                            ? "embedding"
                            : "chat",
                      })
                    )
                  }
                  aria-label={`Model kind ${index + 1}`}
                  className="rounded-lg border px-2 py-1.5 text-[11px] outline-none"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="chat">{t("modelKindChat")}</option>
                  <option value="embedding">{t("modelKindEmbedding")}</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onChange(removeProviderModelFromForm(form, index))
                  }
                  aria-label={t("removeModelLabel")}
                  title={t("removeModelLabel")}
                  className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--danger)",
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {model.roles.length > 0 ? (
                  model.roles.map((role) => (
                    <span
                      key={role}
                      className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor:
                          role === "chat" && model.id === primaryChatId
                            ? "var(--accent-soft)"
                            : "var(--bg-secondary)",
                        borderColor: "var(--border-subtle)",
                        color:
                          role === "chat" && model.id === primaryChatId
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                      }}
                    >
                      {role === "chat"
                        ? t("modelKindChat")
                        : t(ROLE_LABEL_KEYS[role])}
                    </span>
                  ))
                ) : (
                  <span
                    className="text-[10px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t("roleUnconfigured")}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() =>
          onChange(addProviderModelToForm(form, { kind: "chat" }))
        }
        disabled={form.models.length >= 50}
        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-opacity hover:opacity-80 disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-strong)",
        }}
      >
        <Plus className="h-3.5 w-3.5" />
        <span>{t("addModelBtn")}</span>
      </button>

      {validation.hasEmptyModel && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {t("validationModelIdEmpty")}
        </p>
      )}
      {validation.hasDuplicateModel && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {t("validationModelDuplicate")}
        </p>
      )}
      {!validation.hasChatModel && form.models.length > 0 && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {t("validationChatModelRequired")}
        </p>
      )}
    </div>
  );
}
