"use client";
import { useState } from "react";
import { GripVertical, Plus, X } from "lucide-react";
import type { InputSchema, Step } from "../schemas";
import { csv, pretty, type Text } from "../studio";

export function SchemaBuilder({ schema, change, t }: { schema: InputSchema; change: (s: InputSchema) => void; t: Text }) {
  const [key,setKey] = useState("");
  const fields = Object.entries(schema.properties);
  const update = (name: string, patch: Partial<InputSchema["properties"][string]>) =>
    change({ ...schema, properties: { ...schema.properties, [name]: { ...schema.properties[name], ...patch } } });
  return <div className="grid gap-2">
    <strong>{t.schema}</strong>
    {fields.map(([name,f],index) => <div key={name} draggable onDragStart={e => e.dataTransfer.setData("text/x-field",name)}
      onDragOver={e => e.preventDefault()} onDrop={e => {
        const from = fields.findIndex(([k]) => k === e.dataTransfer.getData("text/x-field"));
        if (from < 0) return;
        fields.splice(index,0,...fields.splice(from,1));
        change({ ...schema, properties: Object.fromEntries(fields) });
      }} className="flex flex-wrap items-center gap-2">
      <GripVertical size={15} /><code>{name}</code>
      <select aria-label={t.type} value={f.type} onChange={e => update(name, { type: e.target.value as typeof f.type, enum: undefined, default: undefined })}>
        {["string","number","integer","boolean","array","object","null"].map(type => <option key={type}>{type}</option>)}
      </select>
      <label><input type="checkbox" checked={schema.required.includes(name)} onChange={e => change({
        ...schema, required: e.target.checked ? [...schema.required,name] : schema.required.filter(k => k !== name),
      })}/> {t.required}</label>
      {f.type === "string" && <input className="max-w-36" placeholder={t.options} defaultValue={f.enum?.join(", ")}
        onBlur={e => update(name, { enum: e.target.value ? csv(e.target.value) : undefined })} />}
      <button type="button" title={t.remove} onClick={() => change({ ...schema,
        properties: Object.fromEntries(fields.filter(([k]) => k !== name)), required: schema.required.filter(k => k !== name) })}><X size={14}/></button>
    </div>)}
    <div className="flex gap-2">
      <input value={key} placeholder="field_name" onChange={e => setKey(e.target.value)} />
      <button type="button" disabled={!/^[A-Za-z_][\w-]{0,79}$/.test(key) || key in schema.properties}
        onClick={() => { update(key, { type: "string" }); setKey(""); }}><Plus size={14}/>{t.field}</button>
    </div>
  </div>;
}

export const exampleSteps = {
  tool_call: { kind: "tool_call", tool: "square", args: { n: "{{input.n}}" } },
  js_transform: { kind: "js_transform", code: "return args.input" },
  sub_prompt: { kind: "sub_prompt", prompt: "Summarize {{input}}" },
  branch: { kind: "branch", condition: "{{input.ok}}", then: "end" },
} as const;

export function StepBuilder({ steps, change, t }: { steps: Step[]; change: (s: Step[]) => void; t: Text }) {
  return <div className="grid gap-2">
    <strong>{t.steps}</strong>
    {steps.map((s,index) => {
      const replace = (next: Step) => change(steps.map((item,i) => i === index ? next : item));
      return <div key={index} className="grid gap-2 rounded-lg border border-current/15 p-2">
        <div className="flex items-center gap-2">
          <span>{index+1}</span><input aria-label="ID" value={s.id} onChange={e => replace({ ...s, id: e.target.value })} />
          <select value={s.kind} onChange={e => replace({ id: s.id, ...exampleSteps[e.target.value as Step["kind"]] })}>
            {Object.keys(exampleSteps).map(k => <option key={k}>{k}</option>)}
          </select>
          <button title={t.remove} type="button" onClick={() => change(steps.filter((_,i) => i !== index))}><X size={14}/></button>
        </div>
        {s.kind === "tool_call" && <>
          <input placeholder={t.tool} value={s.tool} onChange={e => replace({ ...s, tool: e.target.value })}/>
          <textarea key={pretty(s.args)} defaultValue={pretty(s.args)} aria-label="args" onBlur={e => {
            try { replace({ ...s, args: JSON.parse(e.target.value) }); } catch { e.target.value = pretty(s.args); }
          }}/>
        </>}
        {s.kind === "js_transform" && <textarea value={s.code} onChange={e => replace({ ...s, code: e.target.value })}/>}
        {s.kind === "sub_prompt" && <textarea value={s.prompt} onChange={e => replace({ ...s, prompt: e.target.value })}/>}
        {s.kind === "branch" && <div className="flex gap-2">{(["condition","then","else"] as const).map(k =>
          <label key={k}>{k}<input value={s[k] ?? ""} onChange={e => replace({ ...s, [k]: e.target.value || undefined })}/></label>)}</div>}
      </div>;
    })}
    <button type="button" onClick={() => change([...steps, { ...exampleSteps.js_transform, id: "step" + (steps.length + 1) }])}>
      <Plus size={14}/>{t.step}</button>
  </div>;
}
