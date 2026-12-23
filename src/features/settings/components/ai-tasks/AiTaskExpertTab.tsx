import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import {
  sanitizeCustomBody,
  sanitizeCustomHeaders,
  sanitizeCustomQueryParams,
} from "@/lib/ai/provider-options-schema";
import { button, input, grid, type Editor } from "./shared";
import { Choice, NumberField } from "./Fields";

function Pairs({
  label,
  data,
  change,
}: {
  label: string;
  data?: Record<string, string>;
  change: (obj?: Record<string, string>) => void;
}) {
  const { t } = useApp();
  const [rows, setRows] = useState<string[][]>(() => Object.entries(data ?? {}));
  const save = (next: string[][]) => {
    setRows(next);
    const record = Object.fromEntries(next.filter(([k, v]) => k.trim() && v.trim()));
    const safe = (label === "customHeaders" ? sanitizeCustomHeaders : sanitizeCustomQueryParams)(record);
    change(Object.keys(safe).length ? safe : undefined);
  };
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <span>{label}</span>
        <button
          className={button}
          disabled={rows.length >= (label === "customHeaders" ? 10 : 20)}
          onClick={() => setRows([...rows, ["", ""]])}
        >
          ＋
        </button>
      </div>
      {rows.map((pair, i) => (
        <div key={i} className="flex gap-1">
          {pair.map((v, j) => (
            <input
              key={j}
              className={input}
              value={v}
              placeholder={t(j ? "taskValue" : "taskName")}
              onChange={(e) =>
                save(rows.map((r, k) => (k === i ? r.map((s, m) => (j === m ? e.target.value : s)) : r)))
              }
            />
          ))}
          <button
            className={button}
            aria-label={t("taskRemove")}
            onClick={() => save(rows.filter((_, k) => k !== i))}
          >
            ×
          </button>
        </div>
      ))}
    </section>
  );
}
function Body({ value, update }: Editor) {
  const { t } = useApp();
  const [raw, setRaw] = useState(() => (value.customBody ? JSON.stringify(value.customBody, null, 2) : ""));
  const [invalid, setInvalid] = useState(false);
  function edit(text: string) {
    setRaw(text);
    try {
      const obj = JSON.parse(text || "{}");
      const clean = sanitizeCustomBody(obj);
      if (!obj || typeof obj !== "object" || Array.isArray(obj) || JSON.stringify(obj) !== JSON.stringify(clean))
        throw new Error();
      update({ customBody: Object.keys(clean).length ? clean : undefined });
      setInvalid(false);
    } catch {
      setInvalid(true);
    }
  }
  return (
    <label className="block">
      customBody
      <textarea
        rows={5}
        spellCheck={false}
        className={input + " font-mono"}
        value={raw}
        placeholder="{}"
        aria-invalid={invalid}
        onChange={(e) => edit(e.target.value)}
      />
      {invalid && (
        <span role="alert" className="text-danger">
          {t("taskInvalid")}
        </span>
      )}
    </label>
  );
}
function flatten(obj: object, prefix = ""): [string, string][] {
  return Object.entries(obj).flatMap(([k, v]): [string, string][] =>
    v && typeof v === "object" && !Array.isArray(v)
      ? flatten(v, prefix + k + ".")
      : v != null && v !== ""
        ? [[prefix + k, Array.isArray(v) ? v.join(", ") || "—" : String(v)]]
        : [],
  );
}
export function AiTaskExpertTab(props: Editor) {
  const { t } = useApp();
  const { task, value, update, resolved } = props;
  return (
    <>
      <section className="space-y-2">
        {task.kind !== "embedding" && <h4 className="font-semibold">{t("taskProtocol")}</h4>}
        {task.kind !== "embedding" && (
          <div className={grid}>
            <Choice
              label="openaiApiMode"
              value={value.openaiApiMode}
              options={[
                ["auto", t("taskAuto")],
                ["chat", "Chat"],
                ["responses", "Responses"],
              ]}
              change={(v) => update({ openaiApiMode: (v as typeof value.openaiApiMode) || undefined })}
            />
            <NumberField
              label="contextWindow"
              min={1024}
              max={2000000}
              value={value.contextWindow}
              onChange={(contextWindow) => update({ contextWindow })}
            />
            {(
              ["supportsVisionOverride", "supportsStructuredOutputOverride", "isReasoningModelOverride"] as const
            ).map((k) => (
              <Choice
                key={k}
                label={k}
                value={value[k]}
                options={[
                  ["auto", t("taskAuto")],
                  ["enabled", t("taskOn")],
                  ["disabled", t("taskOff")],
                ]}
                change={(v) => update({ [k]: v || undefined })}
              />
            ))}
          </div>
        )}
      </section>
      <h4 className="font-semibold">{t("taskRaw")}</h4>
      <p className="text-text-secondary">{t("taskWarning")}</p>
      {(["customHeaders", "customQueryParams"] as const).map((k) => (
        <Pairs key={k} data={value[k]} label={k} change={(v) => update({ [k]: v })} />
      ))}
      <Body {...props} />
      <section className="space-y-2">
        <h4 className="font-semibold">{t("taskInspect")}</h4>
        {resolved && (
          <table className="w-full table-fixed text-left text-[11px]">
            <thead>
              <tr>
                <th>{t("taskName")}</th>
                <th>{t("taskValue")}</th>
                <th className="w-1/4">{t("taskSource")}</th>
              </tr>
            </thead>
            <tbody>
              {flatten(resolved.effectiveConfig).map(([key, v]) => {
                const source = resolved.fieldSources[key] ?? "default";
                return (
                  <tr key={key} className="border-t border-border-subtle align-top">
                    <td className="py-2 pr-1">{key}</td>
                    <td className="py-2 pr-1 font-mono">{v}</td>
                    <td className="py-2">
                      <span
                        className={
                          ["global", "course", "document"].includes(source) ? "text-accent" : "text-text-secondary"
                        }
                      >
                        {t(("task" + source) as "taskglobal")}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
