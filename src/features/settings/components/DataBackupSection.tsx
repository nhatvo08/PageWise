"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { SovereigntyWorkspaceCard } from "@/features/sovereignty";
import { apiFetch } from "@/shared/api/http-client";

const endpoint = "/api/settings/backup";
type Preview = {
  manifest: { appVersion: string; timestamp: string; hasSecret: boolean };
  bytes: number; files: string[];
};

export function DataBackupSection() {
  const { t, locale } = useApp();
  const [stats, setStats] = useState<Record<string, number>>({});
  const [secret, setSecret] = useState(false);
  const [preview, setPreview] = useState<(Preview & { file: File }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    apiFetch<Record<string, number>>(endpoint + "?stats=1").then(setStats).catch(() => setFailed(true));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFailed(false);
    try { await action(); } catch { setFailed(true); } finally { setBusy(false); }
  }

  function download() {
    void run(async () => {
      const response = await fetch(endpoint + "?includeSecret=" + Number(secret));
      if (!response.ok) throw new Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = response.headers.get("content-disposition")?.split('"')[1] || "pagewise.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  }

  function upload(file: File, inspect: boolean) {
    setPreview(null);
    void run(async () => {
      const body = new FormData();
      body.set("file", file);
      body.set("dryRun", inspect ? "1" : "0");
      const result = await apiFetch<Preview>(endpoint, { method: "POST", body });
      if (inspect) setPreview({ file, ...result });
      else window.location.reload();
    });
  }

  const format = (bytes: number) => (bytes / 1048576).toFixed(2) + " MiB";
  return (
    <div className="space-y-5">
      <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-xl border border-border p-5 text-sm">
        <h2 className="font-semibold text-base">{t("backupHeading")}</h2>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {Object.entries(stats).map(([key, value]) => (
            <div key={key} className="rounded-lg bg-bg-secondary p-2 text-xs">{key}<br />{format(value)}</div>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={secret} onChange={e => setSecret(e.target.checked)} />
          {t("backupKey")}
        </label>
        <p className="text-xs text-text-muted">{t("backupWarn")}</p>
        <button className="rounded-lg bg-accent px-3 py-2 text-white" onClick={download}>{t("backupDownload")}</button>
        <label className="block border-t border-border pt-3">{t("backupInspect")}
          <input className="block max-w-full py-2" type="file" accept=".zip" onChange={e => {
            const file = e.target.files?.[0];
            if (file) upload(file, true);
            e.target.value = "";
          }} />
        </label>
        {preview && <div className="space-y-2" role="status">
          <strong className="break-all">{preview.file.name} · v{preview.manifest.appVersion}</strong>
          <p>{new Date(preview.manifest.timestamp).toLocaleString(locale)} · {preview.files.length} {t("backupFiles")} · {format(preview.bytes)}</p>
          <p>{t(preview.manifest.hasSecret ? "backupKey" : "backupNoKey")}</p>
          <p>{t("backupReplace")}</p>
          <button className="rounded-lg border px-3 py-2 text-danger" onClick={() => upload(preview.file, false)}>{t("backupRestore")}</button>
        </div>}
        {failed && <p role="alert">{t("backupFailed")}</p>}
        {busy && <p role="status">{t("backupBusy")}</p>}
      </fieldset>
      <SovereigntyWorkspaceCard />
    </div>
  );
}
