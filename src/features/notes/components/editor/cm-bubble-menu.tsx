"use client";

import { createRoot, type Root } from "react-dom/client";
import type { Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import {
  Bold,
  Code,
  Highlighter,
  Italic,
  Lightbulb,
  Link2,
  ListCollapse,
  PenLine,
  Sigma,
  Sparkles,
  Strikethrough,
} from "lucide-react";
import { translations, type Locale, type TranslationKey } from "@/lib/i18n/translations";
import { insertMarkdownLink, toggleWrap } from "./cm-keymap";

export type SelectionAiAction =
  | "rewrite_selection"
  | "explain_selection"
  | "summarize_selection";

export interface BubbleMenuOptions {
  getLocale: () => Locale;
  getOnSelectionAiAction?: () =>
    | ((action: SelectionAiAction, selectedText: string, start: number) => void)
    | undefined;
  onSelectionAiAction?: (
    action: SelectionAiAction,
    selectedText: string,
    start: number
  ) => void;
}

interface MenuPosition {
  x: number;
  top: number;
  below: boolean;
}

interface BubbleMenuProps {
  view: EditorView;
  position: MenuPosition;
  locale: Locale;
  selectedText: string;
  onSelectionAiAction?: BubbleMenuOptions["onSelectionAiAction"];
  onClose: () => void;
}

function BubbleMenu({
  view,
  position,
  locale,
  selectedText,
  onSelectionAiAction,
  onClose,
}: BubbleMenuProps) {
  const t = (key: TranslationKey) => translations[locale][key];

  const formatActions: Array<{
    key: string;
    icon: typeof Bold;
    label: string;
    run: () => void;
  }> = [
    {
      key: "bold",
      icon: Bold,
      label: t("editorBold"),
      run: () => toggleWrap(view, "**"),
    },
    {
      key: "italic",
      icon: Italic,
      label: t("editorItalic"),
      run: () => toggleWrap(view, "*"),
    },
    {
      key: "strike",
      icon: Strikethrough,
      label: t("editorStrikethrough"),
      run: () => toggleWrap(view, "~~"),
    },
    {
      key: "code",
      icon: Code,
      label: t("editorCode"),
      run: () => toggleWrap(view, "`"),
    },
    {
      key: "math",
      icon: Sigma,
      label: t("editorMath"),
      run: () => toggleWrap(view, "$"),
    },
    {
      key: "highlight",
      icon: Highlighter,
      label: t("editorHighlight"),
      run: () => toggleWrap(view, "=="),
    },
    {
      key: "link",
      icon: Link2,
      label: t("editorLink"),
      run: () => insertMarkdownLink(view),
    },
  ];

  const aiActions: Array<{
    action: SelectionAiAction;
    icon: typeof Sparkles;
    label: string;
  }> = [
    {
      action: "rewrite_selection",
      icon: PenLine,
      label: t("editorAiRewrite"),
    },
    {
      action: "explain_selection",
      icon: Lightbulb,
      label: t("editorAiExplain"),
    },
    {
      action: "summarize_selection",
      icon: ListCollapse,
      label: t("editorAiSummarize"),
    },
  ];

  return (
    <div
      data-pw-bubble-menu="true"
      onMouseDown={(event) => event.preventDefault()}
      className="flex items-center gap-1 rounded-xl border px-1.5 py-1 shadow-lg backdrop-blur"
      style={{
        position: "fixed",
        left: position.x,
        top: position.top,
        transform: position.below
          ? "translate(-50%, 8px)"
          : "translate(-50%, calc(-100% - 8px))",
        zIndex: 80,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      {formatActions.map((action) => {
        const Icon = action.icon;
        return (
          <button
            key={action.key}
            type="button"
            title={action.label}
            aria-label={action.label}
            onClick={() => {
              action.run();
              onClose();
            }}
            className="rounded-md p-1.5 transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}

      {onSelectionAiAction && selectedText.trim() && (
        <>
          <span
            className="mx-0.5 h-4 w-px"
            style={{ backgroundColor: "var(--border-subtle)" }}
          />
          <span
            className="inline-flex items-center gap-1 px-1 text-[10px] font-semibold"
            style={{ color: "var(--accent)" }}
          >
            <Sparkles className="h-3 w-3" />
            {t("editorAskAi")}
          </span>
          {aiActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.action}
                type="button"
                title={action.label}
                aria-label={action.label}
                onClick={() => {
                  onSelectionAiAction(action.action, selectedText, view.state.selection.main.from);
                  onClose();
                }}
                className="rounded-md p-1.5 transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}

class BubbleMenuController {
  private container: HTMLDivElement;
  private root: Root;
  private visible = false;
  private destroyed = false;
  private readonly measureKey = {};
  private view: EditorView;
  private readonly options: BubbleMenuOptions;
  private readonly onScroll = () => {
    if (this.visible && !this.destroyed) this.scheduleMeasure();
  };
  private readonly onResize = () => this.onScroll();
  private readonly onPointerDown = (event: MouseEvent) => {
    if (!this.visible || this.destroyed) return;
    const target = event.target as Node | null;
    if (target && this.container.contains(target)) return;
    this.hide();
  };
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && this.visible && !this.destroyed) {
      this.hide();
    }
  };

  constructor(view: EditorView, options: BubbleMenuOptions) {
    this.view = view;
    this.options = options;
    this.container = document.createElement("div");
    this.root = createRoot(this.container);
    document.body.appendChild(this.container);
    document.addEventListener("mousedown", this.onPointerDown, true);
    document.addEventListener("keydown", this.onKeyDown, true);
    window.addEventListener("scroll", this.onScroll, true);
    window.addEventListener("resize", this.onResize);
  }

  update(view: EditorView) {
    if (this.destroyed) return;
    this.view = view;
    if (view.state.readOnly || !view.hasFocus) {
      this.hide();
      return;
    }
    const selection = view.state.selection.main;
    if (selection.empty) {
      this.hide();
      return;
    }
    const selectedText = view.state.sliceDoc(selection.from, selection.to);
    if (!selectedText.trim()) {
      this.hide();
      return;
    }
    this.scheduleMeasure();
  }

  private getSelectionAiAction(): BubbleMenuOptions["onSelectionAiAction"] {
    return this.options.getOnSelectionAiAction !== undefined
      ? this.options.getOnSelectionAiAction()
      : this.options.onSelectionAiAction;
  }

  private scheduleMeasure() {
    if (this.destroyed) return;
    this.view.requestMeasure<MenuPosition | null>({
      key: this.measureKey,
      read: () => {
        if (this.destroyed) return null;
        if (this.view.state.readOnly || !this.view.hasFocus) return null;
        const range = this.view.state.selection.main;
        if (range.empty) return null;
        const selectedText = this.view.state.sliceDoc(range.from, range.to);
        if (!selectedText.trim()) return null;
        return this.computePosition();
      },
      write: (position) => {
        if (this.destroyed) return;
        if (!position || this.view.state.readOnly || !this.view.hasFocus) {
          this.hide();
          return;
        }
        const range = this.view.state.selection.main;
        if (range.empty) {
          this.hide();
          return;
        }
        const selectedText = this.view.state.sliceDoc(range.from, range.to);
        if (!selectedText.trim()) {
          this.hide();
          return;
        }
        this.visible = true;
        this.root.render(
          <BubbleMenu
            view={this.view}
            position={position}
            locale={this.options.getLocale()}
            selectedText={selectedText}
            onSelectionAiAction={this.getSelectionAiAction()}
            onClose={() => this.hide()}
          />
        );
      },
    });
  }

  private computePosition(): MenuPosition | null {
    const range = this.view.state.selection.main;
    const from = Math.min(range.from, range.to);
    const to = Math.max(range.from, range.to);
    const start = this.view.coordsAtPos(from);
    const end = this.view.coordsAtPos(to);
    if (!start || !end) return null;

    const x = Math.max(180, Math.min(window.innerWidth - 180, (start.left + end.right) / 2));
    const top = Math.min(start.top, end.top);
    const bottom = Math.max(start.bottom, end.bottom);
    const below = top < 70;
    return { x, top: below ? bottom : top, below };
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    if (!this.destroyed) {
      this.root.render(null);
    }
  }

  destroy() {
    this.destroyed = true;
    this.visible = false;
    document.removeEventListener("mousedown", this.onPointerDown, true);
    document.removeEventListener("keydown", this.onKeyDown, true);
    window.removeEventListener("scroll", this.onScroll, true);
    window.removeEventListener("resize", this.onResize);
    this.container.remove();
    const root = this.root;
    queueMicrotask(() => {
      try {
        root.unmount();
      } catch {
        // ignore unmount race
      }
    });
  }
}

export function createObsidianBubbleMenuExtension(
  options: BubbleMenuOptions
): Extension {
  return ViewPlugin.fromClass(
    class {
      controller: BubbleMenuController;

      constructor(view: EditorView) {
        this.controller = new BubbleMenuController(view, options);
        this.controller.update(view);
      }

      update(update: ViewUpdate) {
        if (
          update.selectionSet ||
          update.docChanged ||
          update.focusChanged ||
          update.viewportChanged
        ) {
          this.controller.update(update.view);
        }
      }

      destroy() {
        this.controller.destroy();
      }
    }
  );
}
