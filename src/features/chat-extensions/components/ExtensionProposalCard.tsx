"use client";
import { useState } from "react";
import hljs from "highlight.js/lib/core";
import json from "highlight.js/lib/languages/json";
import { extensionTranslations } from "@/lib/i18n/translations";
import { changeExtension } from "../api";
import type { ExtensionAction } from "../actions";

hljs.registerLanguage("json", json);
function Preview({ value }: { value: unknown }) {
  const html = hljs.highlight(JSON.stringify(value, null, 2), { language: "json" }).value;
  return <pre className="max-h-72 overflow-auto rounded-lg bg-black/10 p-3 text-xs whitespace-pre-wrap break-all"
    dangerouslySetInnerHTML={{ __html: html }} />;
}

export function ExtensionProposalCard({ data, messageId, cardId, locale, streaming, status }: {
  data: ExtensionAction; messageId: string; cardId: string; locale: "vi" | "en"; streaming?: boolean; status?: string;
}) {
  const t = extensionTranslations[locale];
  const [result, setResult] = useState<unknown>();
  const [decision, setDecision] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const cli = data.kind === "execute_cli_tool";
  const resolved = decision || (status !== "pending" && status);
  async function submit(choice: string) {
    setBusy(true);
    setError("");
    try {
      const response = await changeExtension<{ output?: unknown }>("/approve", { messageId, cardId, decision: choice });
      setResult(response.output);
      setDecision(choice);
    } catch (err) { setError(String(err)); }
    finally { setBusy(false); }
  }
  return <section className="my-3 grid gap-2 rounded-xl border border-current/15 p-4 text-sm">
    <div className="flex items-center justify-between gap-2"><strong>{data.spec.name}</strong>
      <span className="rounded bg-amber-500/15 px-2 py-1 text-xs">{t[data.tier]}</span></div>
    {data.previous && <details><summary>{t.previous}</summary>
      <Preview value={Object.fromEntries(Object.entries(data.previous).filter(([k,v]) =>
        JSON.stringify(v) !== JSON.stringify(Reflect.get(data.spec,k))))} />
    </details>}
    <Preview value={cli ? data.argv : data.spec} />
    {data.test && <details open={!data.test.ok}><summary>{data.test.ok ? t.pass : t.fail} · {data.test.durationMs} ms</summary>
      <Preview value={data.test} /></details>}
    {resolved ? <span>{["reject","dismissed"].includes(resolved) ? t.rejected : decision === "disable" ? t.disabled : t.saved}</span> :
      <fieldset disabled={busy || streaming} className="flex flex-wrap gap-3">
        <button className="rounded-lg bg-emerald-700 px-3 py-2 text-white" onClick={() => submit(cli ? "execute" : "enable")}>
          {cli ? t.execute : t.approve}</button>
        {!cli && <button onClick={() => submit("disable")}>{t.saveOff}</button>}
        <button onClick={() => submit("reject")}>{t.reject}</button>
      </fieldset>}
    {result !== undefined && <Preview value={result} />}
    {error && <span role="alert">{error}</span>}
  </section>;
}
