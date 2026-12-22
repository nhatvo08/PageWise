"use client";
import { useState } from "react";
import { apiFetch } from "@/shared/api/http-client";
import type { CustomToolSpec } from "../schemas";
import { endpoint } from "../api";
import { convertArgument } from "../command-parser";
import { ArgumentInputs } from "./QuickFill";
import type { TestReport } from "../actions";
import { pretty, type Text } from "../studio";

export function ToolTestPlayground({ draft, t }: { draft: CustomToolSpec; t: Text }) {
  const [values,setValues] = useState<Record<string,string>>({});
  const [live,setLive] = useState(false);
  const [report,setReport] = useState<TestReport>();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function test() {
    setBusy(true);
    setError("");
    setReport(undefined);
    try {
      const sampleArgs = Object.fromEntries(Object.entries(draft.inputSchema.properties).flatMap(([k,f]) =>
        values[k] === undefined ? [] : [[k, convertArgument(values[k], f)]]));
      setReport(await apiFetch<TestReport>(endpoint + "/tools/test", { method: "POST", body: { draft, sampleArgs, live } }));
    } catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  return <section className="grid gap-2 rounded-xl border border-current/15 p-3">
    <strong>{t.play}</strong>
    <p className="text-xs opacity-75">{t.dry}</p>
    <ArgumentInputs values={values} schema={draft.inputSchema}
      change={(key,value) => setValues({ ...values, [key]: value })} />
    {draft.kind === "http" && <label><input type="checkbox" checked={live}
      onChange={e => setLive(e.target.checked)} /> {t.live}</label>}
    <button type="button" disabled={busy || ["cli","mcp"].includes(draft.kind)} onClick={test}>{busy ? "…" : t.test}</button>
    {error && <p role="alert">{error}</p>}
    {report && <div className="min-w-0" aria-live="polite">
      <strong>{report.ok ? t.pass : t.fail} · {report.durationMs} ms</strong>
      <pre>{t.result} · JSON{"\n"}{pretty(report.output)}{"\n"}{t.logs}{"\n"}{[...report.logs,...report.validationErrors].join("\n")}</pre>
    </div>}
  </section>;
}
