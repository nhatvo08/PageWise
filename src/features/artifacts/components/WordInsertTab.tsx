"use client";

import { useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import {
  BookOpen,
  Code2,
  Image as ImageIcon,
  MessageSquarePlus,
  Minus,
  SeparatorHorizontal,
  Sigma,
  Sparkles,
  Table2,
} from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { OfficeGraphics } from "./OfficeGraphics";
import { insertPageBreak } from "./WordLayout";
import type { CalloutKind } from "./WordRichNodes";
import { isSafeImageSrc } from "./WordMediaNodes";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

export function WordInsertTab({
  editor,
  locale,
  budget,
  table,
}: {
  editor: Editor;
  locale: Locale;
  budget: number;
  table: boolean;
}) {
  const t = translations[locale];
  const [imgUrlOpen, setImgUrlOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState("https://");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const focus = () => editor.chain().focus();

  function insertMath(block: boolean) {
    const sample = block ? "\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)" : "E = mc^2";
    const latex = window.prompt(block ? t.officeInsertMathBlock : t.officeInsertMathInline, sample);
    if (!latex?.trim()) return;
    focus()
      .insertContent({
        type: block ? "wordMathBlock" : "wordMathInline",
        attrs: { latex: latex.trim() },
      })
      .run();
  }

  function insertCallout(kind: CalloutKind) {
    focus()
      .insertContent({
        type: "wordCallout",
        attrs: { kind },
        content: [{ type: "paragraph", content: [{ type: "text", text: t.officeCalloutPlaceholder }] }],
      })
      .run();
  }

  function insertFootnote() {
    const note = window.prompt(t.officeInsertFootnote, "");
    if (!note?.trim()) return;
    const id = "fn" + Date.now().toString(36).slice(-4);
    focus()
      .insertContent({ type: "wordFootnote", attrs: { id, note: note.trim() } })
      .run();
  }

  function insertImageFile(file: File) {
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) return;
    if (file.size > 10 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!isSafeImageSrc(src)) return;
      focus()
        .insertContent({
          type: "wordImage",
          attrs: { src, alt: file.name.slice(0, 120), caption: "", width: 80, align: "center" },
        })
        .run();
    };
    reader.readAsDataURL(file);
  }

  return (
    <>
      <ToolRow>
        <Tool
          title={t.studioTable}
          disabled={table}
          onClick={() => focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          <Table2 />
          {t.studioTable}
        </Tool>
        <Tool title={t.officeInsertImage} onClick={() => fileInputRef.current?.click()}>
          <ImageIcon />
          {t.officePicture}
        </Tool>
        <Tool title={t.officeImageUrl} aria-pressed={imgUrlOpen} onClick={() => setImgUrlOpen(!imgUrlOpen)}>
          URL
        </Tool>
        <input
          ref={fileInputRef}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) insertImageFile(file);
          }}
        />
        <OfficeGraphics
          locale={locale}
          budget={budget}
          current={editor.getAttributes("officeGraphic").box}
          insert={box => {
            const node = { type: "officeGraphic", attrs: { box } };
            if (editor.isActive("officeGraphic")) focus().insertContentAt(editor.state.selection.to, node).run();
            else focus().insertContent(node).run();
          }}
          change={box => focus().updateAttributes("officeGraphic", { box }).run()}
          remove={() => focus().deleteSelection().run()}
        />
        <Tool title={t.officeInsertMathInline} onClick={() => insertMath(false)}>
          <Sigma />
          $x$
        </Tool>
        <Tool title={t.officeInsertMathBlock} onClick={() => insertMath(true)}>
          <Sigma />
          $$
        </Tool>
        <Tool title={t.officeCodeBlock} aria-pressed={editor.isActive("codeBlock")} onClick={() => focus().toggleCodeBlock().run()}>
          <Code2 />
          Code
        </Tool>
      </ToolRow>
      <ToolRow>
        <Tool title={t.officeInsertToc} onClick={() => focus().insertContent({ type: "wordToc" }).run()}>
          <BookOpen />
          {t.officeToc}
        </Tool>
        <Tool title={t.officeInsertFootnote} onClick={insertFootnote}>
          <MessageSquarePlus />
          {t.officeFootnote}
        </Tool>
        {(["note", "info", "tip", "warning"] as const).map(kind => (
          <Tool key={kind} title={`${t.officeCallout}: ${kind}`} onClick={() => insertCallout(kind)}>
            <Sparkles />
            {kind[0].toUpperCase() + kind.slice(1)}
          </Tool>
        ))}
        <Tool title={t.officeDivider} onClick={() => focus().setHorizontalRule().run()}>
          <Minus />
        </Tool>
        <Tool title={t.officeBreak} disabled={table} onClick={() => insertPageBreak(editor)}>
          <SeparatorHorizontal />
          {t.officeBreak}
        </Tool>
      </ToolRow>
      {imgUrlOpen && (
        <ToolRow>
          <input
            type="url"
            className={fieldStyle + " flex-1"}
            aria-label={t.officeImageUrl}
            placeholder="https://example.com/image.png"
            value={imgUrl}
            onChange={e => setImgUrl(e.target.value)}
          />
          <Tool
            title={t.officeApply}
            disabled={!isSafeImageSrc(imgUrl)}
            onClick={() => {
              focus()
                .insertContent({
                  type: "wordImage",
                  attrs: { src: imgUrl.trim(), alt: "", caption: "", width: 80, align: "center" },
                })
                .run();
              setImgUrlOpen(false);
            }}
          >
            {t.officeApply}
          </Tool>
        </ToolRow>
      )}
    </>
  );
}
