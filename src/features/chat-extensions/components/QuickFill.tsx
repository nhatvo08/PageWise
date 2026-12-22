"use client";
import type { InputSchema } from "../schemas";
import { tokens } from "../command-parser";

export function ArgumentInputs({ schema, values, change }: {
  schema: InputSchema; values: Record<string,string>; change: (key: string, value: string) => void;
}) {
  return <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto py-2">
    {Object.entries(schema.properties).map(([key, f]) => {
      const value = values[key] ?? (f.default === undefined ? "" :
        typeof f.default === "object" ? JSON.stringify(f.default) : String(f.default));
      const common = { value, onChange: (e: { target: { value: string } }) => change(key, e.target.value),
        className: "w-full rounded-md border border-current/15 bg-transparent px-2 py-1.5 text-sm" };
      return <label key={key} className="flex min-w-28 flex-1 flex-col gap-1 text-xs" title={f.description}>
        {key}{schema.required.includes(key) ? " *" : ""}
        {f.enum ? <select {...common}><option value="">—</option>
          {f.enum.map(v => <option key={String(v)} value={String(v)}>{String(v)}</option>)}</select> :
          f.type === "boolean" ? <input type="checkbox" checked={value === "true"}
            onChange={e => change(key, String(e.target.checked))} /> :
          <input {...common} type={["number","integer"].includes(f.type) ? "number" : "text"}
            placeholder={f.description || f.type} />}
      </label>;
    })}
  </div>;
}
export function QuickFill({ input, commands, change }: {
  input: string; commands?: readonly { command: string }[]; change: (text: string) => void;
}) {
  const head = input.trimStart().split(/\s/)[0];
  const cmd = commands?.find(c => c.command === head);
  if (!cmd || !("argsSchema" in cmd) || !cmd.argsSchema) return null;
  const schema = cmd.argsSchema as InputSchema;
  if (!Object.keys(schema.properties).length) return null;
  let parts;
  try { parts = tokens(input); } catch { return null; }
  const values: Record<string,string> = {};
  const rest: string[] = [];
  for (const part of parts.slice(1)) {
    const match = /^--([\w-]+)=([\s\S]*)$/.exec(part);
    if (match) values[match[1]] = match[2];
    else rest.push(JSON.stringify(part));
  }
  return <ArgumentInputs schema={schema} values={values} change={(key,value) => {
    if (value === "") delete values[key];
    else values[key] = value;
    change([head, ...Object.entries(values).map(([k,v]) => "--" + k + "=" + JSON.stringify(v)), ...rest].join(" "));
  }} />;
}
