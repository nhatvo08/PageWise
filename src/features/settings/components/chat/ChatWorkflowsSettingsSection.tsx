"use client";

import { useState } from "react";
import { Slash } from "lucide-react";
import {
  BUILTIN_SLASH_COMMAND_META,
  normalizeSlashCommandTrigger,
  type BuiltInSlashCommandMeta,
  type ChatCustomSlashCommand,
} from "../../chat-settings-types";
import type { AppSettingsValues } from "../../types";
import { BuiltinWorkflows } from "./BuiltinWorkflows";
import {
  CustomWorkflowList,
  INITIAL_WORKFLOW_FORM,
  WorkflowFormCard,
  type WorkflowFormValues,
} from "./ChatWorkflowsSettingsSectionParts";

export interface ChatWorkflowsSettingsSectionProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  builtinCommands?: readonly BuiltInSlashCommandMeta[];
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

const WORKSPACE_BUILTIN_IDS = new Set([
  "library", "note", "plan", "research", "analyze", "export", "memory", "skill",
]);

export function ChatWorkflowsSettingsSection({
  appSettings,
  locale,
  builtinCommands = BUILTIN_SLASH_COMMAND_META,
  onUpdate,
}: ChatWorkflowsSettingsSectionProps) {
  const isVi = locale === "vi";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBuiltInId, setEditingBuiltInId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkflowFormValues>(INITIAL_WORKFLOW_FORM);

  const customCommands = appSettings.chatCustomSlashCommands;
  const overridesByBuiltIn = new Map(
    customCommands
      .filter((c) => Boolean(c.overridesBuiltInId))
      .map((c) => [c.overridesBuiltInId!, c])
  );
  const pureCustomCommands = customCommands.filter((c) => !c.overridesBuiltInId);
  const disabledIds = new Set(appSettings.chatDisabledSlashCommands);

  const resetForm = () => {
    setEditingId(null);
    setEditingBuiltInId(null);
    setForm(INITIAL_WORKFLOW_FORM);
  };

  const handleSave = () => {
    const normalized = normalizeSlashCommandTrigger(form.command);
    const tpl = form.promptTemplate.trim();
    if (!normalized || !tpl) return;

    const hasRuntimePatch =
      form.enableWeb || form.enableUrl || form.enableCode || form.enableWorkspace;
    const runtimePatch = hasRuntimePatch
      ? {
          ...(form.enableWeb ? { webSearch: true } : {}),
          ...(form.enableUrl ? { urlContext: true } : {}),
          ...(form.enableCode ? { codeExecution: true } : {}),
          ...(form.enableWorkspace ? { workspaceTools: true } : {}),
        }
      : undefined;

    const item: ChatCustomSlashCommand = {
      id:
        editingId ||
        (editingBuiltInId
          ? `override-${editingBuiltInId}`
          : `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      command: normalized,
      label: form.label.trim() || normalized,
      description: form.description.trim(),
      promptTemplate: tpl,
      ...(editingBuiltInId ? { overridesBuiltInId: editingBuiltInId } : {}),
      ...(form.skillSlug.trim() ? { skillSlug: form.skillSlug.trim().replace(/^\/+/, "") } : {}),
      runtimePatch,
    };

    const existingIdx = customCommands.findIndex((c) => c.id === item.id);
    const next =
      existingIdx >= 0
        ? customCommands.map((c) => (c.id === item.id ? item : c))
        : [item, ...customCommands];
    onUpdate({ chatCustomSlashCommands: next }, { immediate: true });
    resetForm();
  };

  const handleEdit = (c: ChatCustomSlashCommand) => {
    setEditingId(c.id);
    setEditingBuiltInId(c.overridesBuiltInId ?? null);
    setForm({
      command: c.command,
      label: c.label,
      description: c.description,
      promptTemplate: c.promptTemplate,
      skillSlug: c.skillSlug ?? "",
      enableWeb: Boolean(c.runtimePatch?.webSearch),
      enableUrl: Boolean(c.runtimePatch?.urlContext),
      enableCode: Boolean(c.runtimePatch?.codeExecution),
      enableWorkspace: Boolean(c.runtimePatch?.workspaceTools),
    });
  };

  const handleEditBuiltIn = (cmd: BuiltInSlashCommandMeta) => {
    const existing = overridesByBuiltIn.get(cmd.id);
    if (existing) {
      handleEdit(existing);
      return;
    }
    setEditingId(`override-${cmd.id}`);
    setEditingBuiltInId(cmd.id);
    const desc = isVi ? cmd.descVi : cmd.descEn;
    setForm({
      command: cmd.command,
      label: isVi ? cmd.labelVi : cmd.labelEn,
      description: desc,
      promptTemplate: isVi
        ? `${desc}.\n\nYêu cầu của người dùng: {{input}}`
        : `${desc}.\n\nUser request: {{input}}`,
      skillSlug: "",
      enableWeb: cmd.id === "web" || cmd.id === "research",
      enableUrl: cmd.id === "research",
      enableCode: cmd.id === "analyze",
      enableWorkspace: WORKSPACE_BUILTIN_IDS.has(cmd.id),
    });
  };

  const handleResetBuiltIn = (builtInId: string) => {
    onUpdate(
      { chatCustomSlashCommands: customCommands.filter((c) => c.overridesBuiltInId !== builtInId) },
      { immediate: true }
    );
    if (editingBuiltInId === builtInId) resetForm();
  };

  const handleDelete = (id: string) => {
    onUpdate(
      { chatCustomSlashCommands: customCommands.filter((c) => c.id !== id) },
      { immediate: true }
    );
    if (editingId === id) resetForm();
  };

  const toggleBuiltIn = (id: string) => {
    const next = new Set(appSettings.chatDisabledSlashCommands);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onUpdate({ chatDisabledSlashCommands: Array.from(next) }, { immediate: true });
  };

  return (
    <div className="space-y-6">
      <section className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Slash className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi
              ? `Lệnh nhanh tùy chỉnh (Custom Workflows · ${customCommands.length})`
              : `Custom Slash Workflows (${customCommands.length})`}
          </span>
        </div>

        <WorkflowFormCard
          isVi={isVi}
          editingId={editingId}
          form={form}
          onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          onReset={resetForm}
          onSave={handleSave}
        />

        <CustomWorkflowList
          commands={pureCustomCommands}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </section>

      <BuiltinWorkflows
        isVi={isVi}
        builtinCommands={builtinCommands}
        disabledIds={disabledIds}
        overridesByBuiltIn={overridesByBuiltIn}
        handleEditBuiltIn={handleEditBuiltIn}
        handleResetBuiltIn={handleResetBuiltIn}
        toggleBuiltIn={toggleBuiltIn}
      />
    </div>
  );
}
