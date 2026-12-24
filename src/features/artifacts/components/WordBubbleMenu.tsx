"use client";

import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import {
  Bold,
  Code,
  Highlighter,
  Italic,
  Link2,
  MessageSquarePlus,
  Sigma,
  Strikethrough,
  Underline,
} from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import styles from "./word.module.css";

interface Props {
  editor: Editor;
  locale: Locale;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onInsertLink: () => void;
  onInsertMath: () => void;
  onInsertFootnote: () => void;
}

export function WordBubbleMenu({
  editor,
  locale,
  containerRef,
  onInsertLink,
  onInsertMath,
  onInsertFootnote,
}: Props) {
  const t = translations[locale];
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    const update = () => {
      if (editor.isDestroyed || !editor.isFocused) {
        setPos(null);
        return;
      }
      const { from, to, empty } = editor.state.selection;
      if (empty || to - from < 1 || editor.isActive("codeBlock")) {
        setPos(null);
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      try {
        const start = editor.view.coordsAtPos(from);
        const end = editor.view.coordsAtPos(to);
        const rect = container.getBoundingClientRect();
        const midX = (start.left + end.right) / 2 - rect.left + container.scrollLeft;
        const top = start.top - rect.top + container.scrollTop - 42;
        setPos({
          top: Math.max(8, top),
          left: Math.max(12, Math.min(container.scrollWidth - 280, midX - 130)),
        });
      } catch {
        setPos(null);
      }
    };

    editor.on("selectionUpdate", update);
    editor.on("blur", () => setPos(null));
    return () => {
      editor.off("selectionUpdate", update);
    };
  }, [editor, containerRef]);

  if (!pos) return null;

  const focus = () => editor.chain().focus();

  return (
    <div
      className={styles.bubbleMenu}
      style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
      onMouseDown={e => e.preventDefault()}
    >
      <button
        type="button"
        title={t.studioBold}
        aria-pressed={editor.isActive("bold")}
        onClick={() => focus().toggleBold().run()}
      >
        <Bold />
      </button>
      <button
        type="button"
        title={t.studioItalic}
        aria-pressed={editor.isActive("italic")}
        onClick={() => focus().toggleItalic().run()}
      >
        <Italic />
      </button>
      <button
        type="button"
        title={t.officeUnderline}
        aria-pressed={editor.isActive("underline")}
        onClick={() => focus().toggleUnderline().run()}
      >
        <Underline />
      </button>
      <button
        type="button"
        title={t.officeStrike}
        aria-pressed={editor.isActive("strike")}
        onClick={() => focus().toggleStrike().run()}
      >
        <Strikethrough />
      </button>
      <button
        type="button"
        title={t.officeInlineCode}
        aria-pressed={editor.isActive("code")}
        onClick={() => focus().toggleCode().run()}
      >
        <Code />
      </button>
      <button
        type="button"
        title={t.officeHighlight}
        aria-pressed={editor.isActive("highlight")}
        onClick={() => focus().toggleHighlight({ color: "#fde68a" }).run()}
      >
        <Highlighter />
      </button>
      <button type="button" title={t.studioLink} onClick={onInsertLink}>
        <Link2 />
      </button>
      <button type="button" title={t.officeInsertMathInline} onClick={onInsertMath}>
        <Sigma />
      </button>
      <button type="button" title={t.officeInsertFootnote} onClick={onInsertFootnote}>
        <MessageSquarePlus />
      </button>
    </div>
  );
}
