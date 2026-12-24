"use client";

import { Node } from "@tiptap/core";
import katex from "katex";

export type CalloutKind = "note" | "info" | "tip" | "warning";

const CALLOUT_LABELS: Record<CalloutKind, string> = {
  note: "Note",
  info: "Info",
  tip: "Tip",
  warning: "Warning",
};

function renderLatex(el: HTMLElement, latex: string, displayMode: boolean) {
  try {
    el.innerHTML = katex.renderToString(latex || (displayMode ? "\\text{LaTeX}" : "x"), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    el.textContent = latex;
  }
}

export const WordMathInline = Node.create({
  name: "wordMathInline",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      latex: {
        default: "x^2 + y^2 = z^2",
        parseHTML: el => el.getAttribute("data-latex") || el.textContent || "",
        renderHTML: attrs => ({ "data-word-math": "inline", "data-latex": attrs.latex || "" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-word-math="inline"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("span");
      dom.setAttribute("data-word-math", "inline");
      dom.setAttribute("data-latex", node.attrs.latex || "");
      dom.title = "Click to edit LaTeX";
      renderLatex(dom, node.attrs.latex || "", false);

      dom.addEventListener("click", e => {
        e.preventDefault();
        const current = node.attrs.latex || "";
        const next = window.prompt("LaTeX (inline):", current);
        if (next === null) return;
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos == null) return;
        if (!next.trim()) {
          editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
        } else {
          editor
            .chain()
            .focus()
            .setNodeSelection(pos)
            .updateAttributes("wordMathInline", { latex: next.trim() })
            .run();
        }
      });

      return {
        dom,
        update(updatedNode) {
          if (updatedNode.type.name !== "wordMathInline") return false;
          node = updatedNode;
          dom.setAttribute("data-latex", node.attrs.latex || "");
          renderLatex(dom, node.attrs.latex || "", false);
          return true;
        },
      };
    };
  },
});

export const WordMathBlock = Node.create({
  name: "wordMathBlock",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      latex: {
        default: "\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)",
        parseHTML: el => el.getAttribute("data-latex") || el.textContent || "",
        renderHTML: attrs => ({ "data-word-math": "block", "data-latex": attrs.latex || "" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-word-math="block"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("div");
      dom.setAttribute("data-word-math", "block");
      dom.setAttribute("data-latex", node.attrs.latex || "");
      dom.title = "Click to edit LaTeX formula";
      renderLatex(dom, node.attrs.latex || "", true);

      dom.addEventListener("click", e => {
        e.preventDefault();
        const current = node.attrs.latex || "";
        const next = window.prompt("LaTeX (display block):", current);
        if (next === null) return;
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos == null) return;
        if (!next.trim()) {
          editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
        } else {
          editor
            .chain()
            .focus()
            .setNodeSelection(pos)
            .updateAttributes("wordMathBlock", { latex: next.trim() })
            .run();
        }
      });

      return {
        dom,
        update(updatedNode) {
          if (updatedNode.type.name !== "wordMathBlock") return false;
          node = updatedNode;
          dom.setAttribute("data-latex", node.attrs.latex || "");
          renderLatex(dom, node.attrs.latex || "", true);
          return true;
        },
      };
    };
  },
});

export const WordCallout = Node.create({
  name: "wordCallout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      kind: {
        default: "note",
        parseHTML: el => {
          const val = (el.getAttribute("data-word-callout") || "note").toLowerCase();
          return val in CALLOUT_LABELS ? val : "note";
        },
        renderHTML: attrs => ({ "data-word-callout": attrs.kind || "note" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-word-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes, 0];
  },
});

export const WordToc = Node.create({
  name: "wordToc",
  group: "block",
  atom: true,
  selectable: true,
  parseHTML() {
    return [{ tag: "div[data-word-toc]" }];
  },
  renderHTML() {
    return ["div", { "data-word-toc": "true" }];
  },
  addNodeView() {
    return ({ editor }) => {
      const dom = document.createElement("div");
      dom.setAttribute("data-word-toc", "true");
      dom.setAttribute("contenteditable", "false");

      const rebuild = () => {
        dom.innerHTML = "";
        const heading = document.createElement("div");
        heading.setAttribute("data-word-toc-title", "true");
        heading.textContent = "Table of Contents";
        dom.appendChild(heading);

        const list = document.createElement("ul");
        let count = 0;
        editor.state.doc.descendants((n, pos) => {
          if (n.type.name === "heading") {
            const text = n.textContent.trim();
            if (!text) return;
            count++;
            const level = Math.max(1, Math.min(6, Number(n.attrs.level) || 1));
            const li = document.createElement("li");
            li.style.paddingLeft = `${(level - 1) * 14}px`;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = text;
            btn.addEventListener("click", e => {
              e.preventDefault();
              e.stopPropagation();
              editor.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
            });
            li.appendChild(btn);
            list.appendChild(li);
          }
        });

        if (count === 0) {
          const empty = document.createElement("p");
          empty.setAttribute("data-word-toc-empty", "true");
          empty.textContent = "Add headings (H1–H6) to populate the Table of Contents.";
          dom.appendChild(empty);
        } else {
          dom.appendChild(list);
        }
      };

      rebuild();
      editor.on("update", rebuild);

      return {
        dom,
        destroy() {
          editor.off("update", rebuild);
        },
      };
    };
  },
});

export const WordFootnote = Node.create({
  name: "wordFootnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      id: {
        default: "",
        parseHTML: el => el.getAttribute("data-word-footnote") || "",
        renderHTML: attrs => ({ "data-word-footnote": attrs.id || "fn" }),
      },
      note: {
        default: "",
        parseHTML: el => el.getAttribute("data-note") || "",
        renderHTML: attrs => ({ "data-note": attrs.note || "" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "sup[data-word-footnote]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["sup", HTMLAttributes];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement("sup");
      dom.setAttribute("data-word-footnote", node.attrs.id || "fn");
      dom.setAttribute("data-note", node.attrs.note || "");

      const refreshIndex = () => {
        const myPos = typeof getPos === "function" ? getPos() : -1;
        let idx = 0;
        let myIdx = 1;
        editor.state.doc.descendants((n, pos) => {
          if (n.type.name === "wordFootnote") {
            idx++;
            if (pos === myPos) myIdx = idx;
          }
        });
        dom.textContent = `[${myIdx}]`;
        dom.title = node.attrs.note || `Footnote ${myIdx}`;
      };

      refreshIndex();
      editor.on("update", refreshIndex);

      dom.addEventListener("click", e => {
        e.preventDefault();
        const next = window.prompt("Footnote:", node.attrs.note || "");
        if (next === null) return;
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos == null) return;
        if (!next.trim()) {
          editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
        } else {
          editor
            .chain()
            .focus()
            .setNodeSelection(pos)
            .updateAttributes("wordFootnote", { note: next.trim() })
            .run();
        }
      });

      return {
        dom,
        update(updatedNode) {
          if (updatedNode.type.name !== "wordFootnote") return false;
          node = updatedNode;
          dom.setAttribute("data-word-footnote", node.attrs.id || "fn");
          dom.setAttribute("data-note", node.attrs.note || "");
          refreshIndex();
          return true;
        },
        destroy() {
          editor.off("update", refreshIndex);
        },
      };
    };
  },
});

export interface FootnoteEntry {
  index: number;
  pos: number;
  id: string;
  note: string;
}

export function collectFootnotes(doc: {
  descendants: (fn: (node: { type: { name: string }; attrs: Record<string, unknown> }, pos: number) => void) => void;
}): FootnoteEntry[] {
  const items: FootnoteEntry[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "wordFootnote") {
      items.push({
        index: items.length + 1,
        pos,
        id: String(node.attrs.id || `fn-${items.length + 1}`),
        note: String(node.attrs.note || ""),
      });
    }
  });
  return items;
}
