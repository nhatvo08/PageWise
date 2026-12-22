"use client";
import { useState } from "react";
import { ArtifactCodeEditor } from "@/features/artifacts";
import { extensionTranslations, type Locale } from "@/lib/i18n/translations";
import { specs, type Collection, type Spec, type CustomToolSpec, type Scope } from "../schemas";
import { csv, pretty, schemaFor, type StudioData, type Text } from "../studio";
import { SchemaBuilder, StepBuilder, exampleSteps } from "./Builders";
import { ToolTestPlayground } from "./ToolTestPlayground";
import styles from "./Studio.module.css";

const configs = {
  js_sandbox: { code: "return args.input" },
  template: { template: "{{input}}" },
  lookup: { entries: { hello: "Hello" } },
  workflow: { steps: [{ id: "start", ...exampleSteps.js_transform }] },
  cli: { command: "git", args: ["status","--short"] },
  http: { url: "https://example.com", allowedDomains: ["example.com"], method: "GET", query: {}, headers: {} },
  mcp: { tool: "mcp_server_tool", allowedDomains: ["example.com"] },
};
export function newSpec(key: Collection, t: Text): Spec {
  const base = { slug: "my-entry", name: t[key] };
  return specs[key].parse({
    tools: { ...base, slug: "my_tool", kind: "js_sandbox", inputSchema: schemaFor("input"), config: configs.js_sandbox },
    commands: { ...base, promptTemplate: "{{input}}" },
    skills: { ...base, instructionsMarkdown: "# " + t.instructions },
    hooks: { ...base, event: "before_send", actionKind: "prompt_inject", config: { text: "Answer concisely." } },
    plugins: { id: "my-plugin", version: "1.0.0", schemaVersion: 2, name: t.plugins,
      commands: [{ ...base, promptTemplate: "{{input}}" }] },
  }[key]);
}

export function ScopePicker({ value, data, change, t }: {
  value: Scope & { scope: string }; data: StudioData; change: (patch: object) => void; t: Text;
}) {
  const list = value.scope === "project" ? data.projects : data.assistants;
  const field = value.scope === "project" ? "projectId" : "assistantId";
  return <div className={styles.row}>
    <label>{t.scope}<select value={value.scope} onChange={e => change({ scope: e.target.value, projectId: null, assistantId: null })}>
      {(["global","project","assistant"] as const).map(k => <option key={k} value={k}>{t[k]}</option>)}</select></label>
    {value.scope !== "global" && <label>{t.choose}<select value={value[field] || ""} onChange={e => change({ [field]: e.target.value })}>
      <option value="">—</option>{list.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
  </div>;
}

export function SpecEditor({ initial, data, locale, collection, save, cancel, editing }: {
  initial: Spec; data: StudioData; locale: Locale; collection: Collection; editing: boolean;
  save: (spec: Spec, enabled: boolean) => void; cancel: () => void;
}) {
  const t = extensionTranslations[locale];
  const [s,setSpec] = useState(initial);
  const [raw,setRaw] = useState(pretty(initial));
  const [editingRaw,setEditingRaw] = useState(false);
  const [error,setError] = useState("");
  function change(patch: object) {
    const next = { ...s, ...patch };
    setSpec(next);
    setRaw(pretty(next));
    setError("");
  }
  function parse() {
    try {
      const parsed = specs[collection].parse(JSON.parse(raw));
      setSpec(parsed);
      setError("");
      return parsed;
    } catch (e) { setError(t.invalid + " · " + String(e).slice(0,450)); }
  }
  const tool = "kind" in s ? s : null;
  const cmd = "mode" in s ? s : null;
  const steps = tool?.kind === "workflow" ? tool.config.steps : cmd?.mode === "workflow" ? cmd.steps : null;
  const schema = tool?.inputSchema ?? cmd?.argsSchema;
  const script = tool?.kind === "js_sandbox" ? tool.config.code :
    "event" in s && s.actionKind === "js_sandbox" ? s.config.code : undefined;
  const submit = (enable: boolean) => {
    const parsed = parse();
    if (parsed) save(parsed, enable);
  };
  return <fieldset>
    <div className={styles.row}>
      <strong>{t[collection]}</strong>
      <button type="button" className="ml-auto" aria-pressed={editingRaw} onClick={() => {
        if (!editingRaw || parse()) setEditingRaw(!editingRaw);
      }}>{editingRaw ? t.edit : t.code}</button>
    </div>
    {editingRaw ? <div className="h-96 overflow-hidden rounded-lg">
      <ArtifactCodeEditor kind="json" language="json" value={raw} onChange={setRaw} locale={locale} />
    </div> : <>
      <div className={styles.row}>
        <label>{t.name}<input value={s.name} onChange={e => change({ name: e.target.value })}/></label>
        {"slug" in s ? <label>Slug<input value={s.slug} onChange={e => change({ slug: e.target.value })}/></label> :
          <label>ID<input disabled={editing} value={s.id} onChange={e => change({ id: e.target.value })}/></label>}
      </div>
      <label>{t.description}<input value={s.description} onChange={e => change({ description: e.target.value })}/></label>
      <ScopePicker t={t} value={s} data={data} change={change}/>
      {tool && <label>{t.type}<select value={tool.kind} onChange={e => {
        const kind = e.target.value as CustomToolSpec["kind"];
        change({ kind, config: configs[kind], inputSchema: specs.tools.parse({
          ...tool, slug: "tool", name: "tool", kind, config: configs[kind],
          inputSchema: ["mcp","cli","http"].includes(kind) ? {} : schemaFor(kind === "lookup" ? "key" : "input"),
        }).inputSchema });
      }}>{Object.keys(configs).map(k => <option key={k}>{k}</option>)}</select></label>}
      {schema && <SchemaBuilder schema={schema} t={t} change={next => change(tool ? { inputSchema: next } : { argsSchema: next })}/>}
      {tool?.kind === "cli" && <>
        <label>CLI<input value={tool.config.command} onChange={e => change({ config: { ...tool.config, command: e.target.value } })}/></label>
        <label>argv</label>
        <div className="h-52 overflow-hidden rounded-lg">
          <ArtifactCodeEditor kind="code" language="shell" value={tool.config.args.join("\n")} locale={locale}
            onChange={text => change({ config: { ...tool.config, args: text ? text.split("\n") : [] } })}/>
        </div>
        <label><input type="checkbox" checked={tool.confirmOnExecute} onChange={e => change({ confirmOnExecute: e.target.checked })}/> {t.confirmation}</label>
      </>}
      {tool?.kind === "template" && <textarea value={tool.config.template} onChange={e => change({ config: { template: e.target.value } })}/>}
      {tool && ["http","lookup","mcp"].includes(tool.kind) && <JsonInput value={tool.config} change={config => change({ config })} label={tool.kind + " · JSON"}/>}
      {script !== undefined && <div className="h-60 overflow-hidden rounded-lg">
        <ArtifactCodeEditor kind="code" language="javascript" value={script} locale={locale}
          onChange={code => change({ config: { ...(tool?.config ?? {}), code } })} />
      </div>}
      {cmd && <>
        <label>{t.type}<select value={cmd.mode} onChange={e => change({ mode: e.target.value })}>
          <option>prompt</option><option>workflow</option></select></label>
        {cmd.mode === "prompt" && <label>{t.prompt}<textarea value={cmd.promptTemplate}
          onChange={e => change({ promptTemplate: e.target.value })}/></label>}
        <div className={styles.row}>
          <label>{t.provider}<select value={cmd.runtimeOverrides.providerId ?? ""} onChange={e => change({
            runtimeOverrides: { ...cmd.runtimeOverrides, providerId: e.target.value || undefined } })}>
            <option value="">{t.default}</option>{data.providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>{t.model}<input list="pw-models" value={cmd.runtimeOverrides.model ?? ""} onChange={e => change({
            runtimeOverrides: { ...cmd.runtimeOverrides, model: e.target.value || undefined } })}/></label>
          <datalist id="pw-models">{data.providers.map(p => <option key={p.id}>{p.model}</option>)}</datalist>
          <label>{t.skills}<input list="pw-skills" value={cmd.skillSlug ?? ""} onChange={e => change({ skillSlug: e.target.value || null })}/></label>
          <datalist id="pw-skills">{data.skills.map(p => "slug" in p.spec && <option key={p.id}>{p.spec.slug}</option>)}</datalist>
        </div>
      </>}
      {steps && <StepBuilder steps={steps} t={t} change={next => change(tool ? { config: { steps: next } } : { steps: next })}/>}
      {"instructionsMarkdown" in s && <>
        <label>{t.instructions}<textarea rows={5} value={s.instructionsMarkdown} onChange={e => change({ instructionsMarkdown: e.target.value })}/></label>
        <div className={styles.row}>{(["keywords","fileKinds"] as const).map(k => <label key={k}>{k === "keywords" ? t.trigger : t.files}
          <input defaultValue={s.triggers[k]?.join(", ")} onBlur={e => change({ triggers: { ...s.triggers, [k]: csv(e.target.value) } })}/></label>)}</div>
        <label>Regex<input value={s.triggers.regex ?? ""} onChange={e => change({ triggers: { ...s.triggers, regex: e.target.value || undefined } })}/></label>
        <label>{t.bind}<input defaultValue={s.boundToolIds.join(", ")} onBlur={e => change({ boundToolIds: csv(e.target.value) })}/></label>
        <JsonInput label={t.refs} value={s.references} change={references => change({ references })} />
      </>}
      {"event" in s && <>
        <div className={styles.row}>
          <label>{t.event}<select value={s.event} onChange={e => change({ event: e.target.value })}>
            {["before_send","before_tool_call","after_tool_call","after_response"].map(v => <option key={v}>{v}</option>)}</select></label>
          <label>{t.priority}<input type="number" value={s.priority} onChange={e => change({ priority: Number(e.target.value) })}/></label>
          <label>{t.type}<select value={s.actionKind} onChange={e => change({ actionKind: e.target.value,
            config: e.target.value === "js_sandbox" ? { code: "return args" } : { text: "" } })}>
            {["prompt_inject","js_sandbox","block_or_confirm"].map(v => <option key={v}>{v}</option>)}</select></label>
        </div>
        <JsonInput label={t.match} value={s.matcher} change={matcher => change({ matcher })}/>
        {s.actionKind !== "js_sandbox" && <textarea value={s.config.text ?? ""} onChange={e => change({ config: { ...s.config, text: e.target.value } })}/>}
        {s.actionKind === "block_or_confirm" && <label><input type="checkbox" checked={!!s.config.confirm}
          onChange={e => change({ config: { ...s.config, confirm: e.target.checked } })}/> {t.confirmation}</label>}
      </>}
      {"schemaVersion" in s && <pre>{raw}</pre>}
      {tool && <ToolTestPlayground key={raw} draft={tool} t={t}/>}
    </>}
    {error && <p role="alert">{error}</p>}
    <div className={styles.row}>
      <button data-primary onClick={() => submit(true)}>{t.approve}</button>
      <button onClick={() => submit(false)}>{t.saveOff}</button>
      <button onClick={cancel}>{t.cancel}</button>
    </div>
  </fieldset>;
}

function JsonInput({ value, label, change }: { value: unknown; label: string; change: (next: unknown) => void }) {
  const [error,setError] = useState("");
  return <label>{label}<textarea rows={5} className="font-mono" key={pretty(value)}
    defaultValue={pretty(value)} onBlur={e => {
      try { change(JSON.parse(e.target.value)); setError(""); } catch (err) { setError(String(err)); }
    }}/>{error && <span role="alert">{error}</span>}</label>;
}
