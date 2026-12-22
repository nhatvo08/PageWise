"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Code2, Copy, Download, FilePlus2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasData } from "@/contracts";
import { exportCanvasToMermaid, parseMermaidToCanvas } from "./canvas-mermaid";
import {
  importCsvToCanvas,
  importPlantUmlToCanvas,
  importSqlDdlToCanvas,
} from "./engine/codec-importers";
import { makeCanvasId } from "./canvas-prefs";

type ImporterTab = "mermaid" | "sql" | "csv" | "plantuml" | "export";

interface CanvasMermaidModalProps {
  open: boolean;
  data: JsonCanvasData;
  onImportCanvas: (imported: Pick<JsonCanvasData, "nodes" | "edges">) => void;
  onSaveMermaidToNote?: (mermaidCode: string) => void;
  onClose: () => void;
}

const SAMPLE_FLOW = `flowchart TD
  A([Bắt đầu]) --> B[Thu thập dữ liệu]
  B --> C{Hợp lệ?}
  C -->|Có| D[(Lưu Database)]
  C -->|Không| E[Báo lỗi]
  E -.-> B`;

const SAMPLE_SQL = `CREATE TABLE users (
  id UUID PRIMARY KEY,
  email VARCHAR(255),
  name VARCHAR(120)
);
CREATE TABLE notes (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  title TEXT,
  content TEXT
);`;

const SAMPLE_CSV = `id,label,parent
1,Hệ thống PageWise,
2,Reader,1
3,Canvas Studio,1
4,Mermaid 2-way,3
5,SQL / CSV Import,3`;

const SAMPLE_PUML = `@startuml
Client -> API : HTTPS Request
API -> Service : REST / RPC
Service -> DB : SQL Query
DB --> Service : Rows
@enduml`;

export function CanvasMermaidModal({
  open,
  data,
  onImportCanvas,
  onSaveMermaidToNote,
  onClose,
}: CanvasMermaidModalProps) {
  const { locale } = useApp();
  const [tab, setTab] = useState<ImporterTab>("mermaid");
  const [sourcesByTab, setSourcesByTab] = useState<Record<Exclude<ImporterTab, "export">, string>>({
    mermaid: SAMPLE_FLOW,
    sql: SAMPLE_SQL,
    csv: SAMPLE_CSV,
    plantuml: SAMPLE_PUML,
  });
  const [direction, setDirection] = useState<"TD" | "LR">("TD");
  const [copied, setCopied] = useState(false);

  const source = tab === "export" ? "" : sourcesByTab[tab];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const preview = useMemo(() => {
    if (tab === "sql") {
      return { data: importSqlDdlToCanvas(source, { x: 80, y: 80 }, makeCanvasId), kind: "SQL ERD" };
    }
    if (tab === "csv") {
      return { data: importCsvToCanvas(source, { x: 80, y: 80 }, makeCanvasId), kind: "CSV Tree" };
    }
    if (tab === "plantuml") {
      return { data: importPlantUmlToCanvas(source, { x: 80, y: 80 }, makeCanvasId), kind: "PlantUML" };
    }
    const res = parseMermaidToCanvas(source, { x: 80, y: 80 }, makeCanvasId);
    return { data: res.data, kind: res.diagramKind };
  }, [tab, source]);

  const exportedCode = useMemo(
    () => exportCanvasToMermaid(data, direction),
    [data, direction]
  );

  if (!open) return null;

  const switchTab = (next: ImporterTab) => {
    setTab(next);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`\`\`\`mermaid\n${exportedCode}\n\`\`\``);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const tabs: Array<{ id: ImporterTab; label: string }> = [
    { id: "mermaid", label: "Mermaid → Canvas" },
    { id: "sql", label: "SQL DDL → ERD" },
    { id: "csv", label: "CSV → Tree" },
    { id: "plantuml", label: "PlantUML" },
    { id: "export", label: "Canvas → Mermaid" },
  ];

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal,80)] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Code2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>
              {locale === "vi"
                ? "Text → Diagram (Mermaid / SQL / CSV / PlantUML)"
                : "Text → Diagram (Mermaid / SQL / CSV / PlantUML)"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="flex flex-wrap gap-1 border-b px-4 py-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor:
                  tab === item.id ? "var(--accent-soft)" : "transparent",
                color: tab === item.id ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="p-4 space-y-3">
          {tab !== "export" ? (
            <>
              <textarea
                rows={10}
                value={source}
                onChange={(e) => {
                  const val = e.target.value;
                  setSourcesByTab((prev) => ({ ...prev, [tab]: val }));
                }}
                spellCheck={false}
                className="w-full rounded-xl border p-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <div className="flex items-center justify-between">
                <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {locale === "vi"
                    ? `Phát hiện: ${preview.data.nodes.length} node · ${preview.data.edges.length} cạnh (${preview.kind})`
                    : `Detected: ${preview.data.nodes.length} nodes · ${preview.data.edges.length} edges (${preview.kind})`}
                </span>
                <button
                  type="button"
                  disabled={preview.data.nodes.length === 0}
                  onClick={() => {
                    if (preview.data.nodes.length === 0) return;
                    onImportCanvas(preview.data);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
                  style={{ backgroundColor: "var(--accent)" }}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {locale === "vi" ? "Chèn vào Canvas" : "Insert onto Canvas"}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <span style={{ color: "var(--text-muted)" }}>
                    {locale === "vi" ? "Hướng:" : "Direction:"}
                  </span>
                  {(["TD", "LR"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDirection(d)}
                      className="rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                      style={{
                        borderColor:
                          direction === d ? "var(--accent)" : "var(--border-subtle)",
                        backgroundColor:
                          direction === d ? "var(--accent-soft)" : "transparent",
                        color: direction === d ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                  {onSaveMermaidToNote && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveMermaidToNote(exportedCode);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: "var(--accent)" }}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      <span>{locale === "vi" ? "Lưu thành Note" : "Save Note"}</span>
                    </button>
                  )}
                </div>
              </div>
              <pre
                className="max-h-72 overflow-auto rounded-xl border p-3 font-mono text-xs"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {exportedCode}
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
