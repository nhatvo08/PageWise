import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { transformObsidianMarkdown } from "@/components/shared/obsidian-markdown";
import { EditorSelection, EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { markdown } from "@codemirror/lang-markdown";
import {
  smartListEnter,
  toggleBlockPrefix,
  toggleWrap,
} from "@/features/notes/components/editor/cm-keymap";
import { isInsideCode } from "@/features/notes/components/editor/cm-markdown-utils";

function createTestView(doc: string, anchor = doc.length, head = anchor) {
  let state = EditorState.create({
    doc,
    selection: EditorSelection.single(anchor, head),
  });
  return {
    get state() {
      return state;
    },
    composing: false,
    dispatch(spec: Parameters<EditorState["update"]>[0]) {
      state = state.update(spec).state;
    },
    focus() {},
  } as unknown as EditorView;
}

describe("Phase 2 Obsidian markdown rendering", () => {
  it("accepts [[unit:N]] without a label and keeps labelled unit citations intact", () => {
    const output = transformObsidianMarkdown(
      "Refs [[unit:5]] and [[unit:7|Trang 7]].",
      { enableUnitLinks: true, enableObsidian: true }
    );

    expect(output).toContain("[📍 #5](#pw-unit-5)");
    expect(output).toContain("[📍 Trang 7](#pw-unit-7)");
  });

  it("renders Obsidian callouts instead of falling back to a plain blockquote", () => {
    const html = renderToStaticMarkup(
      React.createElement(RichMarkdown, {
        content: "> [!tip] Mẹo hay\n> Nội dung quan trọng",
        enableObsidian: true,
      })
    );

    expect(html).toContain("Mẹo hay");
    expect(html).toContain("Nội dung quan trọng");
    expect(html).not.toContain("<blockquote>");
    expect(html).toContain("border-left-color:#10b981");
  });

  it("keeps heading slug counters deterministic across repeated renders", () => {
    const content = "# Trùng\n\n# Trùng";
    const first = renderToStaticMarkup(
      React.createElement(RichMarkdown, { content, enableObsidian: true })
    );
    const second = renderToStaticMarkup(
      React.createElement(RichMarkdown, { content, enableObsidian: true })
    );

    for (const html of [first, second]) {
      expect(html).toContain('id="trung"');
      expect(html).toContain('id="trung-1"');
      expect(html).not.toContain('id="trung-2"');
    }
  });

  it("toggles inline markers without stacking doubled bold markers", () => {
    const view = createTestView("hello world", 0, 5);
    expect(toggleWrap(view, "**")).toBe(true);
    expect(view.state.doc.toString()).toBe("**hello** world");

    toggleWrap(view, "**");
    expect(view.state.doc.toString()).toBe("hello world");
  });

  it("toggles block prefixes at the start of an empty document without a leading newline", () => {
    const view = createTestView("", 0);
    toggleBlockPrefix(view, "## ");
    expect(view.state.doc.toString()).toBe("## ");

    toggleBlockPrefix(view, "## ");
    expect(view.state.doc.toString()).toBe("");
  });

  it("continues bullets, ordered items, and checklists, then exits on an empty item", () => {
    const bullet = createTestView("- item");
    smartListEnter(bullet);
    expect(bullet.state.doc.toString()).toBe("- item\n- ");
    smartListEnter(bullet);
    expect(bullet.state.doc.toString()).toBe("- item\n");

    const ordered = createTestView("1. item");
    smartListEnter(ordered);
    expect(ordered.state.doc.toString()).toBe("1. item\n2. ");

    const checklist = createTestView("- [ ] task");
    smartListEnter(checklist);
    expect(checklist.state.doc.toString()).toBe("- [ ] task\n- [ ] ");
  });

  it("detects fenced and inline code so autocomplete/auto-pair stays out of code", () => {
    const doc = "text\n```ts\nconst x = 1\n```\n`inline` end";
    const state = EditorState.create({
      doc,
      extensions: [markdown()],
    });
    expect(isInsideCode(state, doc.indexOf("const x"))).toBe(true);
    expect(isInsideCode(state, doc.indexOf("inline"))).toBe(true);
    expect(isInsideCode(state, doc.indexOf("text"))).toBe(false);
  });
});
