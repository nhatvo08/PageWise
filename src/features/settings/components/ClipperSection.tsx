"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";

const url = "/api/settings/clipper";
type Settings = { token: string; origins: string[]; managed: boolean };

export function ClipperSection() {
  const { t } = useApp();
  const [data, setData] = useState<Settings>();
  const [origins, setOrigins] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"clipError" | "clipSaved" | "clipCopied">();

  function apply(next: Settings) {
    setData(next);
    setOrigins(next.origins.join("\n"));
    setShow(false);
  }

  useEffect(() => {
    apiFetch<Settings>(url).then(apply).catch(() => setStatus("clipError"));
  }, []);

  async function change(action: "save" | "generate" | "reset") {
    if ((action === "reset" || (action === "generate" && data?.token)) && !confirm(t("clipConfirm"))) return;
    setBusy(true);
    try {
      apply(await apiFetch<Settings>(url, { method: "POST", body: {
        action, origins: action === "reset" ? [] : origins.split(/[,\n]/).map(s => s.trim()).filter(Boolean),
      } }));
      setStatus("clipSaved");
    } catch { setStatus("clipError"); } finally { setBusy(false); }
  }

  const button = "rounded-lg border border-border-subtle px-3 py-2 hover:bg-bg-secondary";
  return (
    <fieldset disabled={busy} className="min-w-0 rounded-xl border border-border-subtle p-5 space-y-3 text-sm">
      <h2 className="font-semibold text-base">Web Clipper</h2>
      <p className="text-xs text-text-muted">{t("clipHelp")}</p>
      {data?.token && <input aria-label="Clipper Token" className="w-full font-mono text-xs" readOnly
        value={show ? data.token : "••••••••••••"} />}
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={!data} onClick={() => change("generate")}>
          {t(data?.token ? "clipRotate" : "clipGenerate")}
        </button>
        {data?.token && <>
          <button className={button} onClick={() => setShow(!show)}>{t(show ? "clipHide" : "clipShow")}</button>
          <button className={button} onClick={async () => {
            try { await navigator.clipboard.writeText(data.token); setStatus("clipCopied"); }
            catch { setStatus("clipError"); }
          }}>{t("clipCopy")}</button>
        </>}
      </div>
      <label className="block">{t("clipOrigins")}
        <textarea className="mt-1 w-full rounded-lg border border-border-subtle p-2" rows={2}
          value={origins} onChange={e => setOrigins(e.target.value)} placeholder="chrome-extension://…" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={!data} onClick={() => change("save")}>{t("clipSave")}</button>
        <button className={button} onClick={() => change("reset")}>{t("clipReset")}</button>
      </div>
      {status && <p role="status">{t(status)}</p>}
    </fieldset>
  );
}
