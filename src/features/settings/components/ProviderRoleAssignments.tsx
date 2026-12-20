"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { ProviderModelEntry } from "@/lib/ai/provider-models";
import { getFormRoleModel, setFormRoleModel } from "../provider-form";
import type { ProviderFormState } from "../types";

interface ProviderRoleAssignmentsProps {
  form: ProviderFormState;
  onChange: (next: ProviderFormState) => void;
}

interface RoleRowProps {
  label: string;
  checked: boolean;
  checkedDisabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
  value: string;
  onValueChange: (modelId: string | null) => void;
  models: ProviderModelEntry[];
  autoLabel?: string;
  emptyLabel?: string;
}

function RoleRow({
  label,
  checked,
  checkedDisabled,
  onCheckedChange,
  value,
  onValueChange,
  models,
  autoLabel,
  emptyLabel,
}: RoleRowProps) {
  const selectDisabled = models.length === 0;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,230px)] sm:items-center gap-1.5 sm:gap-3">
      <label
        className="flex items-center gap-2 text-xs cursor-pointer"
        style={{ opacity: checkedDisabled ? 0.55 : 1 }}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={checkedDisabled}
          onChange={(e) => onCheckedChange(e.target.checked)}
          className="accent-[var(--accent)]"
        />
        <span>{label}</span>
      </label>
      <select
        value={value}
        disabled={selectDisabled}
        onChange={(e) => onValueChange(e.target.value || null)}
        aria-label={label}
        className="w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-mono outline-none disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {autoLabel && <option value="">{autoLabel}</option>}
        {!autoLabel && models.length === 0 && (
          <option value="">{emptyLabel}</option>
        )}
        {models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.id}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ProviderRoleAssignments({
  form,
  onChange,
}: ProviderRoleAssignmentsProps) {
  const { t } = useApp();
  const chatModels = form.models.filter(
    (model) => model.kind === "chat" && Boolean(model.id.trim())
  );
  const embeddingModels = form.models.filter(
    (model) => model.kind === "embedding" && Boolean(model.id.trim())
  );
  const hasChat = chatModels.length > 0;
  const hasEmbedding = embeddingModels.length > 0;

  return (
    <div
      className="rounded-xl border p-3.5 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="text-xs font-semibold"
        style={{ color: "var(--text-secondary)" }}
      >
        {t("assignRolesTitle")}
      </div>

      <div className="space-y-2.5">
        <RoleRow
          label={t("setDefaultChat")}
          checked={form.isDefaultChat}
          checkedDisabled={!hasChat}
          onCheckedChange={(checked) =>
            onChange({ ...form, isDefaultChat: checked })
          }
          value={getFormRoleModel(form, "chat")}
          onValueChange={(modelId) =>
            onChange(setFormRoleModel(form, "chat", modelId))
          }
          models={chatModels}
          emptyLabel={t("roleUnconfigured")}
        />

        <RoleRow
          label={t("setDefaultFast")}
          checked={form.isDefaultFast}
          checkedDisabled={!hasChat}
          onCheckedChange={(checked) =>
            onChange({ ...form, isDefaultFast: checked })
          }
          value={getFormRoleModel(form, "fast")}
          onValueChange={(modelId) =>
            onChange(setFormRoleModel(form, "fast", modelId))
          }
          models={chatModels}
          autoLabel={t("roleFallbackChat")}
        />

        <RoleRow
          label={t("setDefaultVision")}
          checked={form.isDefaultVision}
          checkedDisabled={!hasChat}
          onCheckedChange={(checked) =>
            onChange({ ...form, isDefaultVision: checked })
          }
          value={getFormRoleModel(form, "vision")}
          onValueChange={(modelId) =>
            onChange(setFormRoleModel(form, "vision", modelId))
          }
          models={chatModels}
          autoLabel={t("roleFallbackChat")}
        />

        <RoleRow
          label={t("setDefaultEmbedding")}
          checked={form.isDefaultEmbedding && hasEmbedding}
          checkedDisabled={!hasEmbedding}
          onCheckedChange={(checked) =>
            onChange({
              ...form,
              isDefaultEmbedding: checked && hasEmbedding,
            })
          }
          value={getFormRoleModel(form, "embedding")}
          onValueChange={(modelId) =>
            onChange(setFormRoleModel(form, "embedding", modelId))
          }
          models={embeddingModels}
          emptyLabel={t("noEmbeddingModelsHint")}
        />
      </div>
    </div>
  );
}
