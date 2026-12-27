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
import { Tool, fieldStyle } from "./ArtifactControls";
import { OfficeRibbonGroup } from "./office-ui/OfficeShell";
import { OfficeModal } from "./office-ui/OfficeModal";

function WordTablePicker({
  editor,
  locale,
  disabled,
}: {
  editor: Editor;
  locale: Locale;
  disabled: boolean;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  const [open, setOpen] = useState(false);
  const [hoverCell, setHoverCell] = useState<[number, number]>([3, 3]);

  return (
    <div className="relative">
      <Tool title={t.studioTable} disabled={disabled} aria-pressed={open} onClick={() => setOpen(v => !v)}>
        <Table2 />
        {t.studioTable}
      </Tool>
      {open && (
        <div className="absolute top-full left-0 z-50 mt-1 w-max rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2.5 shadow-xl">
          <div className="mb-1.5 text-center text-[11px] font-medium text-[#2B579A]">
            {hoverCell[0]} × {hoverCell[1]} {vi ? "Bảng" : "Table"}
          </div>
          <div className="grid grid-cols-[repeat(6,1rem)] gap-1">
            {Array.from({ length: 36 }, (_, idx) => {
              const r = Math.floor(idx / 6) + 1;
              const c = (idx % 6) + 1;
              const active = r <= hoverCell[0] && c <= hoverCell[1];
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={`${t.studioTable} ${r} × ${c}`}
                  onMouseEnter={() => setHoverCell([r, c])}
                  onClick={() => {
                    editor.chain().focus().insertTable({ rows: r, cols: c, withHeaderRow: true }).run();
                    setOpen(false);
                  }}
                  className={`size-4 cursor-pointer rounded-xs border transition-colors ${
                    active ? "border-[#2B579A] bg-[#2B579A]/25" : "border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function WordImageUrlGroup({
  editor,
  locale,
  imgUrl,
  onImgUrlChange,
  onClose,
}: {
  editor: Editor;
  locale: Locale;
  imgUrl: string;
  onImgUrlChange: (val: string) => void;
  onClose: () => void;
}) {
  const t = translations[locale];
  return (
    <OfficeRibbonGroup label="URL">
      <input
        type="url"
        className={fieldStyle + " w-48"}
        aria-label={t.officeImageUrl}
        placeholder="https://example.com/image.png"
        value={imgUrl}
        onChange={e => onImgUrlChange(e.target.value)}
      />
      <Tool
        title={t.officeApply}
        disabled={!isSafeImageSrc(imgUrl)}
        onClick={() => {
          editor
            .chain()
            .focus()
            .insertContent({
              type: "wordImage",
              attrs: { src: imgUrl.trim(), alt: "", caption: "", width: 80, align: "center" },
            })
            .run();
          onClose();
        }}
      >
        {t.officeApply}
      </Tool>
    </OfficeRibbonGroup>
  );
}

function WordMathModal({
  locale,
  mathModal,
  onChange,
  onSubmit,
  onClose,
}: {
  locale: Locale;
  mathModal: { open: boolean; block: boolean; latex: string };
  onChange: (latex: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  return (
    <OfficeModal
      open={mathModal.open}
      title={mathModal.block ? t.officeInsertMathBlock : t.officeInsertMathInline}
      onClose={onClose}
      footer={
        <>
          <Tool title={vi ? "Hủy" : "Cancel"} onClick={onClose}>
            {vi ? "Hủy" : "Cancel"}
          </Tool>
          <button
            type="button"
            disabled={!mathModal.latex.trim()}
            onClick={onSubmit}
            className="cursor-pointer rounded-md bg-[#2B579A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#22467c] disabled:opacity-40"
          >
            {t.officeApply}
          </button>
        </>
      }
    >
      <label className="block space-y-1.5">
        <span className="text-[11px] text-[var(--text-secondary)]">LaTeX (KaTeX)</span>
        <textarea
          autoFocus
          rows={3}
          className={fieldStyle + " w-full font-mono"}
          value={mathModal.latex}
          onChange={e => onChange(e.target.value)}
        />
      </label>
    </OfficeModal>
  );
}

function WordFootnoteModal({
  locale,
  footnoteModal,
  onChange,
  onSubmit,
  onClose,
}: {
  locale: Locale;
  footnoteModal: { open: boolean; text: string };
  onChange: (text: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const t = translations[locale];
  const vi = locale === "vi";
  return (
    <OfficeModal
      open={footnoteModal.open}
      title={t.officeInsertFootnote}
      onClose={onClose}
      footer={
        <>
          <Tool title={vi ? "Hủy" : "Cancel"} onClick={onClose}>
            {vi ? "Hủy" : "Cancel"}
          </Tool>
          <button
            type="button"
            disabled={!footnoteModal.text.trim()}
            onClick={onSubmit}
            className="cursor-pointer rounded-md bg-[#2B579A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#22467c] disabled:opacity-40"
          >
            {t.officeApply}
          </button>
        </>
      }
    >
      <textarea
        autoFocus
        rows={3}
        className={fieldStyle + " w-full"}
        placeholder={vi ? "Nhập nội dung chú thích chân trang..." : "Enter footnote content..."}
        value={footnoteModal.text}
        onChange={e => onChange(e.target.value)}
      />
    </OfficeModal>
  );
}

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
  const vi = locale === "vi";
  const [imgUrlOpen, setImgUrlOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState("https://");
  const [mathModal, setMathModal] = useState<{ open: boolean; block: boolean; latex: string }>({
    open: false,
    block: false,
    latex: "E = mc^2",
  });
  const [footnoteModal, setFootnoteModal] = useState<{ open: boolean; text: string }>({
    open: false,
    text: "",
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const focus = () => editor.chain().focus();

  function submitMath() {
    if (!mathModal.latex.trim()) return;
    focus()
      .insertContent({
        type: mathModal.block ? "wordMathBlock" : "wordMathInline",
        attrs: { latex: mathModal.latex.trim() },
      })
      .run();
    setMathModal(m => ({ ...m, open: false }));
  }

  function submitFootnote() {
    if (!footnoteModal.text.trim()) return;
    const id = "fn" + Date.now().toString(36).slice(-4);
    focus()
      .insertContent({ type: "wordFootnote", attrs: { id, note: footnoteModal.text.trim() } })
      .run();
    setFootnoteModal({ open: false, text: "" });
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
      <OfficeRibbonGroup label={vi ? "Trang & Bảng" : "Pages & Tables"}>
        <Tool title={t.officeBreak} disabled={table} onClick={() => insertPageBreak(editor)}>
          <SeparatorHorizontal />
          {t.officeBreak}
        </Tool>
        <WordTablePicker editor={editor} locale={locale} disabled={table} />
      </OfficeRibbonGroup>

      <OfficeRibbonGroup label={vi ? "Minh họa" : "Illustrations"}>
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
      </OfficeRibbonGroup>

      <OfficeRibbonGroup label={vi ? "Ký hiệu & Khối" : "Symbols & Blocks"}>
        <Tool title={t.officeInsertMathInline} onClick={() => setMathModal({ open: true, block: false, latex: "E = mc^2" })}>
          <Sigma />
          $x$
        </Tool>
        <Tool
          title={t.officeInsertMathBlock}
          onClick={() => setMathModal({ open: true, block: true, latex: "\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)" })}
        >
          <Sigma />
          $$
        </Tool>
        <Tool title={t.officeCodeBlock} aria-pressed={editor.isActive("codeBlock")} onClick={() => focus().toggleCodeBlock().run()}>
          <Code2 />
          Code
        </Tool>
        <Tool title={t.officeInsertToc} onClick={() => focus().insertContent({ type: "wordToc" }).run()}>
          <BookOpen />
          {t.officeToc}
        </Tool>
        <Tool title={t.officeInsertFootnote} onClick={() => setFootnoteModal({ open: true, text: "" })}>
          <MessageSquarePlus />
          {t.officeFootnote}
        </Tool>
        <Tool title={t.officeDivider} onClick={() => focus().setHorizontalRule().run()}>
          <Minus />
        </Tool>
      </OfficeRibbonGroup>

      <OfficeRibbonGroup label={vi ? "Khung nổi bật" : "Callouts"}>
        {(["note", "info", "tip", "warning"] as const).map(kind => (
          <Tool key={kind} title={`${t.officeCallout}: ${kind}`} onClick={() => insertCallout(kind)}>
            <Sparkles />
            {kind[0].toUpperCase() + kind.slice(1)}
          </Tool>
        ))}
      </OfficeRibbonGroup>

      {imgUrlOpen && (
        <WordImageUrlGroup
          editor={editor}
          locale={locale}
          imgUrl={imgUrl}
          onImgUrlChange={setImgUrl}
          onClose={() => setImgUrlOpen(false)}
        />
      )}

      <WordMathModal
        locale={locale}
        mathModal={mathModal}
        onChange={latex => setMathModal(m => ({ ...m, latex }))}
        onSubmit={submitMath}
        onClose={() => setMathModal(m => ({ ...m, open: false }))}
      />

      <WordFootnoteModal
        locale={locale}
        footnoteModal={footnoteModal}
        onChange={text => setFootnoteModal(f => ({ ...f, text }))}
        onSubmit={submitFootnote}
        onClose={() => setFootnoteModal({ open: false, text: "" })}
      />
    </>
  );
}
