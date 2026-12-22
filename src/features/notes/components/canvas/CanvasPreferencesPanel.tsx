"use client";

import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { DEFAULT_CANVAS_PREFS, loadCanvasPreferences, saveCanvasPreferences, type CanvasPreferences } from "./canvas-prefs";

export function CanvasPreferencesPanel() {
  const { t } = useApp();
  const [prefs, setPrefs] = useState(loadCanvasPreferences);
  const update = (patch: Partial<CanvasPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveCanvasPreferences(next);
  };
  return (
    <section className="rounded-2xl bg-bg-elevated border border-border-subtle p-5 space-y-5 text-sm">
      <h2 className="font-semibold text-base">{t("settingsCanvas")}</h2>
      <p className="text-text-secondary">{t("settingsDevice")}</p>
      <div className="flex gap-2">
        {(["trackpad", "mouse"] as const).map(inputMode => (
          <button key={inputMode} type="button" aria-pressed={prefs.inputMode === inputMode}
            className="rounded-lg px-4 py-2 border border-border-subtle aria-pressed:bg-accent-soft aria-pressed:text-accent aria-pressed:border-accent"
            onClick={() => update({ inputMode })}>{t(inputMode === "mouse" ? "settingsMouse" : "settingsTrackpad")}</button>
        ))}
      </div>
      {(["snapEnabled", "showMinimap"] as const).map(key =>
        <label className="flex gap-3 items-center" key={key}>
          <input type="checkbox" className="accent-accent size-4" checked={prefs[key]} onChange={e => update({ [key]: e.target.checked })} />
          {t(key === "snapEnabled" ? "settingsSnap" : "settingsMinimap")}
        </label>
      )}
      <button type="button" className="text-accent" onClick={() => update(DEFAULT_CANVAS_PREFS)}>{t("settingsReset")}</button>
    </section>
  );
}
