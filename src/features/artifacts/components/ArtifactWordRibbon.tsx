"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Eraser, Highlighter, Italic, Link2, List,
  ListOrdered, Minus, Quote, Strikethrough, Table2, Underline } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { OfficeGraphics } from "./OfficeGraphics";
import { WordLayout } from "./WordLayout";
import { type PageSetup, wordColor, wordFonts, wordSizes } from "../word-source";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

export function ArtifactWordRibbon({ editor, locale, page, update, budget }: { budget:number; editor: Editor; locale: Locale; page: PageSetup; update:(patch:Partial<PageSetup>)=>void }) {
  const t = translations[locale];
  const [layout,setLayout]=useState(false);
  const [link, setLink] = useState<string | null>(null);
  const text = editor.getAttributes("textStyle");
  const heading = editor.getAttributes("heading").level ?? 0;
  const focus = () => editor.chain().focus();
  const validLink = !link || /^(?:https?:\/\/|mailto:)/i.test(link);
  const table = editor.isActive("table");
  return <div className="max-h-[44%] shrink-0 overflow-auto" onMouseDown={e => {
    if ((e.target as Element).closest("button")) e.preventDefault();
  }}>
    <ToolRow>
      <select aria-label={t.studioHeading} className={fieldStyle+" max-w-32"} value={heading}
        onChange={e => e.target.value === "0" ? focus().setParagraph().run() :
          focus().setHeading({ level: Number(e.target.value) as 1|2|3|4|5|6 }).run()}>
        <option value={0}>{t.officeNormal}</option>
        {[1,2,3,4,5,6].map(n => <option key={n} value={n}>{t.studioHeading} {n}</option>)}
      </select>
      <select aria-label={t.officeFont} value={text.fontFamily?.replaceAll('"',"") || "Arial"}
        className={fieldStyle+" max-w-32"} onChange={e => focus().setFontFamily(e.target.value).run()}>
        {wordFonts.map(font => <option key={font}>{font}</option>)}
      </select>
      <select aria-label={t.officeSize} className={fieldStyle} value={text.fontSize ?? ""}
        onChange={e => e.target.value ? focus().setFontSize(e.target.value).run() : focus().unsetFontSize().run()}>
        <option value="">pt</option>
        {wordSizes.map(n => <option value={n+"pt"} key={n}>{n}</option>)}
      </select>
      <Tool title={t.studioBold} aria-pressed={editor.isActive("bold")} onClick={() => focus().toggleBold().run()}><Bold/></Tool>
      <Tool title={t.studioItalic} aria-pressed={editor.isActive("italic")} onClick={() => focus().toggleItalic().run()}><Italic/></Tool>
      <Tool title={t.officeUnderline} aria-pressed={editor.isActive("underline")} onClick={() => focus().toggleUnderline().run()}><Underline/></Tool>
      <Tool title={t.officeStrike} aria-pressed={editor.isActive("strike")} onClick={() => focus().toggleStrike().run()}><Strikethrough/></Tool>
      <input aria-label={t.officeTextColor} title={t.officeTextColor} type="color" className="size-6 cursor-pointer"
        value={wordColor(text.color ?? "") || "#202a3b"} onChange={e => focus().setColor(e.target.value).run()}/>
      <Tool title={t.officeHighlight} aria-pressed={editor.isActive("highlight")}
        onClick={() => focus().toggleHighlight({ color: "#fde68a" }).run()}><Highlighter/></Tool>
      <Tool title={t.officeSuper} aria-pressed={editor.isActive("sup")} onClick={()=>focus().toggleMark("sup").run()}>x²</Tool>
      <Tool title={t.officeSub} aria-pressed={editor.isActive("sub")} onClick={()=>focus().toggleMark("sub").run()}>x₂</Tool>
      <Tool title={t.officeClear} onClick={() => focus().unsetAllMarks().clearNodes().run()}><Eraser/></Tool>
    </ToolRow>
    <ToolRow>
      {([["left",AlignLeft,t.officeLeft],["center",AlignCenter,t.officeCenter],["right",AlignRight,t.officeRight],
        ["justify",AlignJustify,t.officeJustify]] as const).map(([align,Icon,label]) =>
        <Tool key={align} title={label} aria-pressed={editor.isActive({ textAlign: align })}
          onClick={() => focus().setTextAlign(align).run()}><Icon/></Tool>)}
      <Tool title={t.studioList} aria-pressed={editor.isActive("bulletList")} onClick={() => focus().toggleBulletList().run()}><List/></Tool>
      <Tool title={t.officeNumbered} aria-pressed={editor.isActive("orderedList")} onClick={() => focus().toggleOrderedList().run()}><ListOrdered/></Tool>
      <Tool title={t.officeQuote} aria-pressed={editor.isActive("blockquote")} onClick={() => focus().toggleBlockquote().run()}><Quote/></Tool>
      <Tool title={t.officeDivider} onClick={() => focus().setHorizontalRule().run()}><Minus/></Tool>
      <Tool title={t.studioLink} aria-pressed={link !== null || editor.isActive("link")}
        onClick={() => setLink(link === null ? editor.getAttributes("link").href ?? "https://" : null)}><Link2/></Tool>
      <Tool title={t.studioTable} disabled={table}
        onClick={() => focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2/>{t.studioTable}</Tool>
      <OfficeGraphics locale={locale} budget={budget} current={editor.getAttributes("officeGraphic").box}
        insert={box=>{
          const node={type:"officeGraphic",attrs:{box}};
          if (editor.isActive("officeGraphic")) focus().insertContentAt(editor.state.selection.to,node).run();
          else focus().insertContent(node).run();
        }}
        change={box=>focus().updateAttributes("officeGraphic",{box}).run()}
        remove={()=>focus().deleteSelection().run()}/>
      <Tool title={t.officePageSetup} aria-pressed={layout} onClick={()=>setLayout(!layout)}>{t.officePageSetup}</Tool>
    </ToolRow>
    {layout && <WordLayout editor={editor} locale={locale} page={page} update={update}/>}
    {link !== null && <ToolRow>
      <input className={fieldStyle+" flex-1"} type="url" value={link} aria-label={t.studioLink} onChange={e => setLink(e.target.value)}/>
      <Tool title={t.officeApply} disabled={!validLink} onClick={() => {
        const chain = focus().extendMarkRange("link");
        if (!link) chain.unsetLink().run();
        else if (editor.state.selection.empty && !editor.isActive("link")) {
          chain.insertContent({ type: "text", text: link, marks: [{ type: "link", attrs: { href: link } }] }).run();
        } else chain.setLink({ href: link }).run();
        setLink(null);
      }}>{t.officeApply}</Tool>
    </ToolRow>}
    {table && <ToolRow>
      <label>{t.officeCellShade} <input type="color" className="size-5" aria-label={t.officeCellShade}
        value={editor.getAttributes("tableCell").shade || editor.getAttributes("tableHeader").shade || "#e7effb"}
        onChange={e=>focus().setCellAttribute("shade",e.target.value).run()}/></label>
      <Tool title={t.officeNoFill} onClick={()=>focus().setCellAttribute("shade",null).run()}>{t.officeNoFill}</Tool>
      <Tool title={t.studioAddRow} onClick={() => focus().addRowAfter().run()}>+ {t.studioRow}</Tool>
      <Tool title={t.officeAddColumn} onClick={() => focus().addColumnAfter().run()}>+ {t.studioCol}</Tool>
      <Tool title={t.studioRemoveRow} onClick={() => focus().deleteRow().run()}>− {t.studioRow}</Tool>
      <Tool title={t.officeDeleteColumn} onClick={() => focus().deleteColumn().run()}>− {t.studioCol}</Tool>
      <Tool title={t.officeMerge} disabled={!editor.can().mergeCells()} onClick={()=>focus().mergeCells().run()}>{t.officeMerge}</Tool>
      <Tool title={t.officeSplit} disabled={!editor.can().splitCell()} onClick={()=>focus().splitCell().run()}>{t.officeSplit}</Tool>
      <Tool title={t.officeHeaderRow} aria-pressed={editor.isActive("tableHeader")} onClick={()=>focus().toggleHeaderRow().run()}>{t.officeHeaderRow}</Tool>
      <Tool title={t.officeDeleteTable} onClick={() => focus().deleteTable().run()}>{t.officeDeleteTable}</Tool>
    </ToolRow>}
  </div>;
}
