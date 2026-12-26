"use client";

import { Extension, Node } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { getCachedHighlightJs, loadHighlightJs } from "@/lib/highlight-loader";

export type ImageAlign = "left" | "center" | "right";

export function isSafeImageSrc(src: string): boolean {
  return /^(?:https?:\/\/|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i.test(src.trim());
}

export const WordImage = Node.create({
  name: "wordImage",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      src: {
        default: "",
        parseHTML: el => el.querySelector("img")?.getAttribute("src") || el.getAttribute("data-src") || "",
      },
      alt: {
        default: "",
        parseHTML: el => el.querySelector("img")?.getAttribute("alt") || "",
      },
      caption: {
        default: "",
        parseHTML: el => el.querySelector("figcaption")?.textContent || "",
      },
      width: {
        default: 80,
        parseHTML: el => {
          const val = Number(el.getAttribute("data-width"));
          return Number.isFinite(val) ? Math.max(15, Math.min(100, Math.round(val))) : 80;
        },
      },
      align: {
        default: "center" as ImageAlign,
        parseHTML: el => {
          const val = el.getAttribute("data-align");
          return val === "left" || val === "right" ? val : "center";
        },
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: "figure[data-word-image]",
        getAttrs: el => {
          const src = el.querySelector("img")?.getAttribute("src") || el.getAttribute("data-src") || "";
          return isSafeImageSrc(src) ? {} : false;
        },
      },
      {
        tag: "img[src]",
        getAttrs: el => {
          const src = el.getAttribute("src") || "";
          if (!isSafeImageSrc(src)) return false;
          return { src, alt: el.getAttribute("alt") || "", caption: "", width: 80, align: "center" };
        },
      },
    ];
  },
  renderHTML({ node }) {
    const attrs = {
      "data-word-image": "true",
      "data-align": node.attrs.align || "center",
      "data-width": String(node.attrs.width || 80),
    };
    const img = ["img", { src: node.attrs.src || "", alt: node.attrs.alt || "" }];
    if (node.attrs.caption) {
      return ["figure", attrs, img, ["figcaption", {}, node.attrs.caption]];
    }
    return ["figure", attrs, img];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const figure = document.createElement("figure");
      figure.setAttribute("data-word-image", "true");

      const frame = document.createElement("div");
      frame.setAttribute("data-word-image-frame", "true");

      const img = document.createElement("img");
      img.draggable = false;
      frame.appendChild(img);

      const handle = document.createElement("span");
      handle.setAttribute("data-word-image-resize", "true");
      handle.title = "Drag to resize";
      frame.appendChild(handle);

      const bar = document.createElement("div");
      bar.setAttribute("data-word-image-bar", "true");
      for (const align of ["left", "center", "right"] as const) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = align === "left" ? "⫷" : align === "center" ? "⫶" : "⫸";
        btn.title = align;
        btn.addEventListener("mousedown", e => e.preventDefault());
        btn.addEventListener("click", e => {
          e.preventDefault();
          e.stopPropagation();
          const pos = typeof getPos === "function" ? getPos() : undefined;
          if (pos != null) {
            editor.chain().focus().setNodeSelection(pos).updateAttributes("wordImage", { align }).run();
          }
        });
        bar.appendChild(btn);
      }

      const capBtn = document.createElement("button");
      capBtn.type = "button";
      capBtn.textContent = "Aa";
      capBtn.title = "Edit caption";
      capBtn.addEventListener("mousedown", e => e.preventDefault());
      capBtn.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        const next = window.prompt("Caption:", node.attrs.caption || "");
        if (next === null) return;
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos != null) {
          editor.chain().focus().setNodeSelection(pos).updateAttributes("wordImage", { caption: next.trim() }).run();
        }
      });
      bar.appendChild(capBtn);
      frame.appendChild(bar);

      const caption = document.createElement("figcaption");
      figure.appendChild(frame);
      figure.appendChild(caption);

      const sync = () => {
        figure.setAttribute("data-align", node.attrs.align || "center");
        figure.setAttribute("data-width", String(node.attrs.width || 80));
        frame.style.width = `${node.attrs.width || 80}%`;
        img.src = node.attrs.src || "";
        img.alt = node.attrs.alt || "";
        caption.textContent = node.attrs.caption || "";
        caption.style.display = node.attrs.caption ? "block" : "none";
      };
      sync();

      handle.addEventListener("mousedown", e => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startWidth = Number(node.attrs.width) || 80;
        const parentWidth = figure.clientWidth || 600;
        let currentWidth = startWidth;

        const onMove = (ev: MouseEvent) => {
          const deltaPct = ((ev.clientX - startX) / parentWidth) * 100;
          currentWidth = Math.max(15, Math.min(100, Math.round(startWidth + deltaPct)));
          frame.style.width = `${currentWidth}%`;
        };
        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          const pos = typeof getPos === "function" ? getPos() : undefined;
          if (pos != null && currentWidth !== startWidth) {
            editor.chain().focus().setNodeSelection(pos).updateAttributes("wordImage", { width: currentWidth }).run();
          }
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });

      return {
        dom: figure,
        update(updatedNode) {
          if (updatedNode.type.name !== "wordImage") return false;
          node = updatedNode;
          sync();
          return true;
        },
      };
    };
  },
});

export const WordTaskList = Node.create({
  name: "taskList",
  group: "block list",
  content: "taskItem+",
  parseHTML() {
    return [{ tag: 'ul[data-type="taskList"]', priority: 51 }];
  },
  renderHTML() {
    return ["ul", { "data-type": "taskList" }, 0];
  },
});

export const WordTaskItem = Node.create({
  name: "taskItem",
  content: "paragraph block*",
  defining: true,
  addAttributes() {
    return {
      checked: {
        default: false,
        parseHTML: el => el.getAttribute("data-checked") === "true",
        renderHTML: attrs => ({ "data-checked": attrs.checked ? "true" : "false" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'li[data-type="taskItem"]', priority: 51 }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["li", { "data-type": "taskItem", ...HTMLAttributes }, 0];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const li = document.createElement("li");
      li.setAttribute("data-type", "taskItem");
      li.setAttribute("data-checked", node.attrs.checked ? "true" : "false");

      const label = document.createElement("label");
      label.setAttribute("contenteditable", "false");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(node.attrs.checked);
      checkbox.addEventListener("change", () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos == null) return;
        const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          checked: checkbox.checked,
        });
        editor.view.dispatch(tr);
      });
      label.appendChild(checkbox);

      const content = document.createElement("div");
      li.appendChild(label);
      li.appendChild(content);

      return {
        dom: li,
        contentDOM: content,
        update(updatedNode) {
          if (updatedNode.type.name !== "taskItem") return false;
          node = updatedNode;
          li.setAttribute("data-checked", node.attrs.checked ? "true" : "false");
          checkbox.checked = Boolean(node.attrs.checked);
          return true;
        },
      };
    };
  },
});

const codeHighlightKey = new PluginKey<DecorationSet>("wordCodeHighlight");

function docHasCodeBlock(doc: Parameters<typeof DecorationSet.create>[0]): boolean {
  let found = false;
  doc.descendants((node) => {
    if (found) return false;
    if (node.type.name === "codeBlock") {
      found = true;
      return false;
    }
    return undefined;
  });
  return found;
}

function highlightCodeBlocks(doc: Parameters<typeof DecorationSet.create>[0]): DecorationSet {
  const hljs = getCachedHighlightJs();
  if (!hljs) return DecorationSet.empty;
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "codeBlock") return;
    const text = node.textContent;
    if (!text) return;
    const lang = typeof node.attrs.language === "string" ? node.attrs.language.trim() : "";
    let html = "";
    try {
      html =
        lang && hljs.getLanguage(lang)
          ? hljs.highlight(text, { language: lang, ignoreIllegals: true }).value
          : hljs.highlightAuto(text).value;
    } catch {
      return;
    }
    const container = document.createElement("div");
    container.innerHTML = html;
    let offset = pos + 1;
    const walk = (el: globalThis.Node, classNames: string[]) => {
      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === 3) {
          const len = (child.textContent ?? "").length;
          if (len > 0 && classNames.length > 0) {
            decos.push(Decoration.inline(offset, offset + len, { class: classNames.join(" ") }));
          }
          offset += len;
        } else if (child.nodeType === 1) {
          const cls = (child as HTMLElement).className;
          walk(child, cls ? [...classNames, cls] : classNames);
        }
      }
    };
    walk(container, []);
  });
  return DecorationSet.create(doc, decos);
}

export const WordCodeHighlight = Extension.create({
  name: "wordCodeHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: codeHighlightKey,
        state: {
          init: (_, state) => highlightCodeBlocks(state.doc),
          apply: (tr, prev, oldState, nextState) => {
            if (tr.getMeta(codeHighlightKey)) return highlightCodeBlocks(nextState.doc);
            if (!tr.docChanged) return prev;
            if (!docHasCodeBlock(nextState.doc)) {
              return docHasCodeBlock(oldState.doc) ? DecorationSet.empty : prev;
            }
            return highlightCodeBlocks(nextState.doc);
          },
        },
        view(editorView) {
          let cancelled = false;
          const ensureLoaded = () => {
            if (getCachedHighlightJs() || !docHasCodeBlock(editorView.state.doc)) return;
            void loadHighlightJs().then(() => {
              if (!cancelled && !editorView.isDestroyed) {
                editorView.dispatch(editorView.state.tr.setMeta(codeHighlightKey, true));
              }
            });
          };
          ensureLoaded();
          return {
            update() {
              ensureLoaded();
            },
            destroy() {
              cancelled = true;
            },
          };
        },
        props: {
          decorations(state) {
            return codeHighlightKey.getState(state) ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});
