"use client";

import { autocompletion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { linter, type Diagnostic } from "@codemirror/lint";
import type { Extension } from "@codemirror/state";
import { hoverTooltip } from "@codemirror/view";
import {
  pythonLspCompleteApi,
  pythonLspDiagnosticsApi,
  pythonLspHoverApi,
} from "../ide-api";

export interface PythonLspExtensionConfig {
  sessionId: string | null;
  projectId?: string | null;
  filePath: string;
  enabled: boolean;
}

export function createPythonLspExtensions(cfg: PythonLspExtensionConfig): Extension[] {
  if (!cfg.enabled || !cfg.sessionId) return [];

  const sessionId = cfg.sessionId;
  const projectId = cfg.projectId;
  const filePath = cfg.filePath;

  const completionSource = async (
    context: CompletionContext
  ): Promise<CompletionResult | null> => {
    const word = context.matchBefore(/[\w.]+/);
    if (!word && !context.explicit) return null;
    if (word && word.from === word.to && !context.explicit) return null;

    const pos = context.pos;
    const lineObj = context.state.doc.lineAt(pos);
    const line = lineObj.number;
    const col = pos - lineObj.from;
    const code = context.state.doc.toString();

    const controller = new AbortController();
    context.addEventListener("abort", () => controller.abort());

    try {
      const { items } = await pythonLspCompleteApi({
        sessionId,
        projectId,
        code,
        line,
        col,
        filePath,
        signal: controller.signal,
      });
      if (!items.length) return null;

      const textBefore = word ? word.text : "";
      const lastDot = textBefore.lastIndexOf(".");
      const from = word ? (lastDot >= 0 ? word.from + lastDot + 1 : word.from) : pos;

      return {
        from,
        options: items.map((item) => ({
          label: item.label,
          type: item.kind,
          detail: item.detail,
          info: item.documentation,
        })),
        validFor: /^\w*$/,
      };
    } catch {
      return null;
    }
  };

  const pythonLinter = linter(
    async (view): Promise<Diagnostic[]> => {
      const code = view.state.doc.toString();
      if (!code.trim()) return [];
      try {
        const { diagnostics } = await pythonLspDiagnosticsApi({
          sessionId,
          projectId,
          code,
          filePath,
        });
        const doc = view.state.doc;
        return diagnostics
          .filter((d) => d.line >= 1 && d.line <= doc.lines)
          .map((d) => {
            const startLine = doc.line(d.line);
            const endLine = doc.line(Math.min(doc.lines, Math.max(d.line, d.endLine)));
            const from = Math.min(startLine.to, startLine.from + Math.max(0, d.col));
            const to = Math.max(
              from,
              Math.min(endLine.to, endLine.from + Math.max(1, d.endCol))
            );
            return {
              from,
              to: to === from ? Math.min(doc.length, from + 1) : to,
              severity: d.severity,
              source: d.code ? `${d.source}:${d.code}` : d.source,
              message: d.message,
            };
          });
      } catch {
        return [];
      }
    },
    { delay: 550 }
  );

  const pythonHover = hoverTooltip(async (view, pos) => {
    const lineObj = view.state.doc.lineAt(pos);
    const col = pos - lineObj.from;
    const lineText = lineObj.text;
    const ch = lineText[col] ?? lineText[col - 1] ?? "";
    if (!/[A-Za-z0-9_]/.test(ch)) return null;

    try {
      const { result } = await pythonLspHoverApi({
        sessionId,
        projectId,
        code: view.state.doc.toString(),
        line: lineObj.number,
        col,
        filePath,
      });
      if (!result.found) return null;

      return {
        pos,
        above: true,
        create() {
          const dom = document.createElement("div");
          dom.className = "pw-cm-hover-tooltip";
          dom.style.cssText =
            "max-width:420px;max-height:220px;overflow:auto;padding:8px 10px;border-radius:8px;font-size:11.5px;line-height:1.45;background:var(--bg-elevated);color:var(--text-primary);border:1px solid var(--border-subtle);box-shadow:0 8px 24px rgba(0,0,0,0.22);";
          if (result.signature) {
            const sig = document.createElement("div");
            sig.style.cssText =
              "font-family:var(--font-mono,monospace);font-weight:600;color:var(--accent);margin-bottom:4px;white-space:pre-wrap;word-break:break-word;";
            sig.textContent = result.signature;
            dom.appendChild(sig);
          }
          if (result.documentation) {
            const docEl = document.createElement("pre");
            docEl.style.cssText =
              "margin:0;white-space:pre-wrap;word-break:break-word;font-family:inherit;color:var(--text-secondary);font-size:11px;";
            docEl.textContent = result.documentation;
            dom.appendChild(docEl);
          }
          return { dom };
        },
      };
    } catch {
      return null;
    }
  });

  return [
    autocompletion({
      override: [completionSource],
      activateOnTyping: true,
      maxRenderedOptions: 40,
    }),
    pythonLinter,
    pythonHover,
  ];
}
