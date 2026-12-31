import {
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
import type { Locale } from "@/lib/i18n/translations";
import { NOTE_TEMPLATES } from "@/lib/learning/note-templates";
import { isInsideCode, isInsideUrl, normalizeSearchText } from "./cm-markdown-utils";

export interface SlashCommandOptions {
  getLocale: () => Locale;
  getCurrentUnit?: () => { index: number; label: string } | null;
  onPickImage?: () => void;
  onPickAttachment?: () => void;
}

type SlashGroup = "heading" | "list" | "block" | "insert" | "template";

interface SlashCommandItem {
  id: string;
  title: Record<Locale, string>;
  keywords: string[];
  icon: string;
  group: SlashGroup;
  kind: "block" | "inline" | "action";
  text?: string;
  cursorOffset?: number;
  triggerCompletion?: boolean;
  pickImage?: boolean;
  pickAttachment?: boolean;
}

function item(
  id: string,
  icon: string,
  group: SlashGroup,
  kind: SlashCommandItem["kind"],
  title: Record<Locale, string>,
  keywords: string[],
  text?: string,
  extra?: Partial<SlashCommandItem>
): SlashCommandItem {
  return { id, icon, group, kind, title, keywords, text, ...extra };
}

function buildSlashCommands(
  locale: Locale,
  currentUnit: { index: number; label: string } | null
): SlashCommandItem[] {
  const calloutTitle = (tag: string) =>
    locale === "vi" ? `Ghi chú ${tag}` : `Note ${tag}`;
  const unitText = currentUnit
    ? `[[unit:${currentUnit.index}|${currentUnit.label}]]`
    : "[[unit:|]]";

  const commands: SlashCommandItem[] = [
    item("h1", "H1", "heading", "block", { vi: "Tiêu đề 1", en: "Heading 1" }, ["h1", "tieu de", "heading"], "# "),
    item("h2", "H2", "heading", "block", { vi: "Tiêu đề 2", en: "Heading 2" }, ["h2", "tieu de", "heading"], "## "),
    item("h3", "H3", "heading", "block", { vi: "Tiêu đề 3", en: "Heading 3" }, ["h3", "tieu de", "heading"], "### "),
    item("bullet", "•", "list", "block", { vi: "Danh sách gạch đầu dòng", en: "Bullet list" }, ["bullet", "gach dau dong", "list"], "- "),
    item("ordered", "1.", "list", "block", { vi: "Danh sách đánh số", en: "Numbered list" }, ["ordered", "danh sach", "number"], "1. "),
    item("checklist", "☑", "list", "block", { vi: "Checklist", en: "Checklist" }, ["checklist", "todo", "task", "viec"], "- [ ] "),
    item("callout-note", "💡", "block", "block", { vi: "Callout Ghi chú", en: "Note callout" }, ["callout", "note", "ghi chu"], `> [!note] ${calloutTitle("note")}\n> `),
    item("callout-tip", "✨", "block", "block", { vi: "Callout Mẹo", en: "Tip callout" }, ["callout", "tip", "meo"], `> [!tip] ${calloutTitle("tip")}\n> `),
    item("callout-warning", "⚠️", "block", "block", { vi: "Callout Cảnh báo", en: "Warning callout" }, ["callout", "warning", "canh bao"], `> [!warning] ${calloutTitle("warning")}\n> `),
    item("callout-important", "❗", "block", "block", { vi: "Callout Quan trọng", en: "Important callout" }, ["callout", "important", "quan trong"], `> [!important] ${calloutTitle("important")}\n> `),
    item("code", "```", "block", "block", { vi: "Khối mã nguồn", en: "Code block" }, ["code", "ma nguon", "block"], "```\n\n```", { cursorOffset: 4 }),
    item("math", "∑", "block", "block", { vi: "Công thức toán", en: "Math block" }, ["math", "latex", "cong thuc", "toan"], "$$\n\n$$", { cursorOffset: 3 }),
    item("table", "▦", "block", "block", { vi: "Bảng Markdown", en: "Markdown table" }, ["table", "bang"], "| Cột 1 | Cột 2 |\n| --- | --- |\n|  |  |", { cursorOffset: 2 }),
    item("hr", "—", "block", "block", { vi: "Đường kẻ ngang", en: "Horizontal rule" }, ["hr", "divider", "duong ke"], "---"),
    item("mermaid-flow", "◈", "block", "block", { vi: "Sơ đồ Mermaid (Flowchart)", en: "Mermaid diagram (Flowchart)" }, ["mermaid", "flowchart", "so do"], "```mermaid\nflowchart TD\n  A[Bắt đầu] --> B[Kết thúc]\n```"),
    item("mermaid-mindmap", "◎", "block", "block", { vi: "Sơ đồ Mermaid (Mindmap)", en: "Mermaid diagram (Mindmap)" }, ["mermaid", "mindmap", "so do"], "```mermaid\nmindmap\n  root((Chủ đề))\n    Nhánh 1\n    Nhánh 2\n```"),
    item("wikilink", "[[", "insert", "inline", { vi: "Liên kết ghi chú [[...]]", en: "Link note [[...]]" }, ["wikilink", "link", "lien ket"], "[[]]", { cursorOffset: 2, triggerCompletion: true }),
    item("unit-link", "📍", "insert", "inline", { vi: "Chèn [[unit:...]]", en: "Insert [[unit:...]]" }, ["unit", "trang", "muc", "page"], unitText, { cursorOffset: unitText.length }),
    item("image", "🖼", "insert", "action", { vi: "Chèn ảnh", en: "Insert image" }, ["image", "anh", "picture"], undefined, { pickImage: true }),
    item("attach", "📎", "insert", "action", { vi: "Đính kèm tài liệu (PDF, Word, Excel, PPT, Code...)", en: "Attach document (PDF, DOCX, Excel, PPT, Code...)" }, ["attach", "file", "tai lieu", "pdf", "word", "excel", "dinh kem", "document"], undefined, { pickAttachment: true }),
  ];

  // Only surface templates in the locale that is currently active, but keep
  // searchable labels for both languages.
  for (const template of NOTE_TEMPLATES) {
    if (template.id === "blank") continue;
    commands.push(
      item(
        `template-${template.id}`,
        "📝",
        "template",
        "block",
        { vi: template.label.vi, en: template.label.en },
        [
          "template",
          "mau",
          "m\u1eabu",
          template.id,
          template.label.vi,
          template.label.en,
        ],
        template.content[locale]
      )
    );
  }

  return commands;
}

function matchQuery(haystack: string, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

function applySlashCommand(
  view: EditorView,
  command: SlashCommandItem,
  from: number,
  to: number,
  options: SlashCommandOptions
): void {
  if (command.kind === "action" && command.pickImage) {
    view.dispatch({ changes: { from, to, insert: "" } });
    options.onPickImage?.();
    return;
  }
  if (command.kind === "action" && command.pickAttachment) {
    view.dispatch({ changes: { from, to, insert: "" } });
    options.onPickAttachment?.();
    return;
  }

  let text = command.text ?? "";
  let insertFrom = from;
  let prefix = "";

  if (command.kind === "block") {
    const line = view.state.doc.lineAt(from);
    const before = view.state.sliceDoc(line.from, from);
    if (before.trim()) {
      prefix = "\n";
    } else {
      const indent = /^[ \t]*/.exec(before)?.[0] ?? "";
      insertFrom = line.from + indent.length;
    }
  }

  if (text.startsWith("[[") && !text.endsWith("]]")) {
    text = `${text}]]`;
  }

  const insert = `${prefix}${text}`;
  const cursorOffset = command.cursorOffset ?? text.length;
  const cursor = insertFrom + prefix.length + Math.min(cursorOffset, text.length);

  view.dispatch({
    changes: { from: insertFrom, to, insert },
    selection: { anchor: cursor },
    scrollIntoView: true,
  });
  view.focus();

  if (command.triggerCompletion) startCompletion(view);
}

export function createSlashCommandSource(
  options: SlashCommandOptions
): CompletionSource {
  return (context: CompletionContext): CompletionResult | null => {
    const { state, pos } = context;
    const line = state.doc.lineAt(pos);
    const column = pos - line.from;
    const before = line.text.slice(0, column);
    const match = /(?:^|[ \t])\/([^\n/]*)$/.exec(before);
    if (!match) return null;

    if (isInsideCode(state, pos) || isInsideUrl(line.text, column)) return null;

    const query = match[1];
    const slashIndex = before.length - query.length - 1;
    const from = line.from + slashIndex;
    const locale = options.getLocale();
    const commands = buildSlashCommands(locale, options.getCurrentUnit?.() ?? null);
    const filtered = commands.filter((command) => {
      const haystack = normalizeSearchText(
        [
          command.title.vi,
          command.title.en,
          command.id,
          ...command.keywords,
        ].join(" ")
      );
      return matchQuery(haystack, query);
    });

    if (filtered.length === 0) return null;

    const groupLabel: Record<SlashGroup, Record<Locale, string>> = {
      heading: { vi: "Tiêu đề", en: "Heading" },
      list: { vi: "Danh sách", en: "List" },
      block: { vi: "Khối nội dung", en: "Blocks" },
      insert: { vi: "Chèn", en: "Insert" },
      template: { vi: "Mẫu ghi chú", en: "Templates" },
    };

    const completionOptions: Completion[] = filtered.map((command) => ({
      label: command.title[locale],
      displayLabel: `${command.icon}  ${command.title[locale]}`,
      detail: groupLabel[command.group][locale],
      section: groupLabel[command.group][locale],
      type: "text",
      apply(view, _completion, applyFrom, applyTo) {
        applySlashCommand(view, command, applyFrom, applyTo, options);
      },
    }));

    return { from, options: completionOptions, filter: false };
  };
}