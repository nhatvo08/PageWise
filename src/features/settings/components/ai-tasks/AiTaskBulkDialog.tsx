import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { aiTaskRegistry, aiTaskGroupRegistry, type AiTaskDescriptor } from "@/core";
import { presets, applyPreset, getPresetPatchForTask } from "../../ai-tasks";
import { parseTaskOverride, type AiTaskRoutingMap } from "../../ai-routing-types";
import type { ProviderRow } from "../../types";
import { input, button, compatible, type Scope } from "./shared";
import { Choice } from "./Fields";

export function AiTaskBulkDialog({
  task,
  scope,
  clone,
  close,
  providers,
  routing,
  save,
}: {
  task: AiTaskDescriptor;
  scope: Scope;
  clone: boolean;
  close: () => void;
  providers: ProviderRow[];
  routing: AiTaskRoutingMap;
  save: (v: AiTaskRoutingMap) => void;
}) {
  const { locale, t } = useApp();
  const label = locale === "vi" ? "labelVi" : "labelEn";
  const dialog = useRef<HTMLDialogElement>(null);
  const [group, setGroup] = useState(task.group);
  const [source, setSource] = useState("");
  const [action, setAction] = useState("balanced");
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const all = aiTaskRegistry.list().filter((item) => item.scopes.includes(scope));
  const p = providers.find((p) => p.id === provider);
  const targets = all.filter(
    (item) =>
      (!group || item.group === group) &&
      (action === "inherit" ||
        (action === "provider"
          ? p && compatible(p, item) && (!model || (item.kind === "embedding") === (task.kind === "embedding"))
          : !!getPresetPatchForTask(action, item))),
  );
  const sources = all.filter(
    (x) => x.id !== task.id && routing[x.id] && (x.kind === "embedding") === (task.kind === "embedding"),
  );
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const submit = () => {
    const next = { ...routing };
    if (clone) {
      next[task.id] = parseTaskOverride(task, { ...routing[source] });
    } else
      for (const item of targets) {
        const current = next[item.id] ?? {};
        if (action === "provider")
          next[item.id] = { ...current, providerId: provider, model: model.trim() || undefined };
        else if (action === "inherit") delete next[item.id];
        else next[item.id] = applyPreset(current, action, item);
      }
    save(next);
    close();
  };
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="m-auto w-[min(92vw,420px)] space-y-4 rounded-2xl border border-border-subtle bg-bg-elevated p-5 text-xs text-text-primary shadow-xl backdrop:bg-black/40"
    >
      <h3 className="text-base font-semibold">{clone ? t("taskClone") : t("taskBulk")}</h3>
      {clone ? (
        sources.length ? (
          <Choice
            label={t("taskClone") + " → " + task[label]}
            value={source}
            placeholder={t("taskSelect")}
            options={sources.map((x) => [x.id, x[label]])}
            change={setSource}
          />
        ) : <p className="text-text-secondary">{t("taskNoSource")}</p>
      ) : (
        <>
          <Choice
            label={t("taskGroup")}
            placeholder={t("taskAll")}
            value={group}
            options={aiTaskGroupRegistry.list().map((g) => [g.id, g[label]])}
            change={setGroup}
          />
          <label className="block">
            {t("taskAction")}
            <select className={input} value={action} onChange={(e) => setAction(e.target.value)}>
              {presets.map(([id, vi, en]) => (
                <option key={id} value={id}>
                  {id === "inherit" ? t("taskReset") : locale === "vi" ? vi : en}
                </option>
              ))}
              <option value="provider">{t("taskprovider")} + {t("taskModel")}</option>
            </select>
          </label>
          {action === "provider" && (
            <>
              <Choice
                label={t("taskprovider")}
                value={provider}
                options={providers.map((x) => [x.id, x.name])}
                change={setProvider}
              />
              <label className="block">
                {t("taskModel")}
                <input
                  className={input}
                  value={model}
                  placeholder={t("taskInherit")}
                  onChange={(e) => setModel(e.target.value)}
                />
              </label>
            </>
          )}
          {action === "inherit" && <p className="text-danger">{t("taskBulkResetHint")}</p>}
          <p>
            {t("taskCount")} · {targets.length}
          </p>
        </>
      )}
      <div className="flex justify-end gap-2">
        <button className={button} onClick={close}>
          {t("taskCancel")}
        </button>
        <button
          className={button + " bg-accent-soft text-accent"}
          disabled={clone ? !source : !targets.length}
          onClick={submit}
        >
          {t("taskApply")}
        </button>
      </div>
    </dialog>
  );
}
