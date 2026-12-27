"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, CloudCheck, Loader2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { isSettingModified, settingsRegistry, type SettingTier } from "@/core";
import { getSettingsGroups, tabFor } from "../navigation";
import { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { ProviderDrawer } from "./ProviderDrawer";
import { SettingsOverview } from "./SettingsOverview";
import { SettingsPanels, type SettingsWorkspaceSlots } from "./SettingsPanels";
import { FeatureFields } from "./FeatureFields";
import { SaveStatusBadge } from "./SaveStatusBadge";
import { SettingsSearchBar } from "./SettingsSearchBar";
import { SettingsSearchResults } from "./SettingsSearchResults";
import { SettingsTreeSidebar } from "./SettingsTreeSidebar";

export function SettingsWorkspace({ slots }: { slots?: SettingsWorkspaceSlots } = {}) {
  const { t, locale, theme } = useApp();
  const isVi = locale === "vi";
  const label = isVi ? "labelVi" : "labelEn";
  const groups = useMemo(getSettingsGroups, []);
  const sections = groups.flatMap(g => g.items);
  const param = useSearchParams().get("tab");
  const tab = sections.find(s => s.tab === tabFor(param??"") || s.id === param)?.tab ?? "overview";
  const ws = useSettingsWorkspace(tab);
  const active = sections.find(s => s.tab === ws.activeTab);
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<SettingTier | "all">("all");
  const [modified, setModified] = useState(false);
  const searching = !!query.trim() || modified || tier !== "all";
  const values: Record<string, unknown> = { ...ws.appSettings, theme, locale };
  const counts: Record<string, number> = {};
  let count = 0;
  for (const d of settingsRegistry.list()) {
    if (ws.loading || d.secret || !isSettingModified(d, values[d.id])) continue;
    const key = tabFor(d.section);
    counts[key] = (counts[key] ?? 0) + 1;
    count++;
  }

  const clear = () => { setQuery(""); setTier("all"); setModified(false); };
  const select = (next: string) => {
    clear();
    if (ws.activeTab !== next) ws.setActiveTab(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const statuses = Object.values(ws.saveStatus);
  const busy = ws.syncing || statuses.includes("saving");
  const failed = statuses.includes("error");
  const status = failed ? "error" : busy ? "saving" : statuses.includes("saved") ? "saved" : "idle";

  return (
    <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 sm:p-7 xl:p-9 space-y-5 [&_button:enabled]:cursor-pointer">
      <header className="flex items-center gap-4 justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("settingsTitle")}</h1>
          <p className="mt-1 text-sm text-text-secondary">{t("settingsSummary")}</p>
        </div>
        <div role="status" className="shrink-0">
          {status === "idle" ? <span className="hidden sm:flex gap-2 text-xs text-text-secondary items-center">
            <CloudCheck size={16} />{t("settingsAuto")}
          </span> : <SaveStatusBadge status={status} />}
        </div>
      </header>
      <SettingsSearchBar {...{query, tier, modified, count, setQuery, setTier, clear}} toggle={() => setModified(v => !v)} />
      {(ws.errorBanner || failed || ws.loadFailed) && (
        <div role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-danger flex justify-between gap-2">
          <span>{ws.errorBanner ?? t("autoSaveError")}</span>
          <button type="button" onClick={ws.retry} className="underline shrink-0">{t("settingsRetry")}</button>
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[238px_minmax(0,1fr)] xl:gap-8 items-start">
        <SettingsTreeSidebar key={ws.activeTab} active={ws.activeTab} {...{groups, counts, select}} />
        <div className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&_select]:max-w-full [&_input]:max-w-full">
          {ws.loading || ws.loadFailed || (!searching && (statuses.includes("saving") || failed) && active?.category === "data") ? (
            !failed && !ws.loadFailed && <div role="status" className="flex items-center gap-2 text-sm text-text-secondary py-5">
              <Loader2 size={16} className="animate-spin"/>{t(ws.loading ? "settingsLoading" : "settingsWait")}
            </div>
          ) : searching ? (
            <SettingsSearchResults {...{query, tier, modified, sections, ws, values, select, clear}} busy={busy || failed}/>
          ) : active ? (
            <>
              <div className="flex items-center gap-1.5 text-[13px] text-text-secondary">
                <button type="button" className="hover:text-accent" onClick={() => select("overview")}>{t("settingsOverview")}</button>
                <ChevronRight size={14}/>{groups.find(g => g.id === active.category)?.[label]}
                <ChevronRight size={14}/><span className="font-medium text-text-primary">{active[label]}</span>
              </div>
              <FeatureFields section={active} ws={ws} />
              <SettingsPanels ws={ws} slots={slots} />
            </>
          ) : <SettingsOverview {...{ws, groups, select}} />}
        </div>
      </div>

      <ProviderDrawer
        open={ws.drawerOpen}
        form={ws.form}
        saving={ws.savingProvider}
        testingKey={ws.testingKey}
        testResult={ws.testResult}
        discoveringModels={ws.discoveringModels}
        discoveredModels={ws.discoveredModels}
        discoverError={ws.discoverError}
        errorMessage={ws.errorBanner}
        onChange={ws.setForm}
        onApplyPreset={ws.applyPreset}
        onDiscoverModels={() => void ws.handleDiscoverModels()}
        onTestChat={() => void ws.handleTestProvider({})}
        onTestEmbedding={() =>
          void ws.handleTestProvider({ testEmbedding: true })
        }
        onClose={ws.closeDrawer}
        onSubmit={ws.handleSaveProvider}
      />

      <ConfirmDialog
        open={ws.pendingDeleteProviderId !== null}
        title={
          isVi
            ? "Xóa cấu hình AI này?"
            : "Delete this AI configuration?"
        }
        description={
          isVi
            ? "Cấu hình và API key đã lưu của nhà cung cấp này sẽ bị xóa vĩnh viễn."
            : "This provider configuration and its stored API key will be permanently removed."
        }
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        danger
        loading={ws.deletingProvider}
        onCancel={ws.cancelDeleteProvider}
        onConfirm={() => void ws.confirmDeleteProvider()}
      />
    </main>
  );
}
