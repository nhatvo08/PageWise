"use client";

import { Extension, Node, type Editor } from "@tiptap/core";
import { IndentDecrease, IndentIncrease, SeparatorHorizontal } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { gapOptions, lineOptions, type PageSetup } from "../word-source";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

export const PageBreak = Node.create({
  name:"pageBreak", group:"block", atom:true, selectable:true,
  parseHTML:()=>[{tag:"div[data-page-break]"}],
  renderHTML:()=>["div",{"data-page-break":"true"}],
  addKeyboardShortcuts() {
    return {"Mod-Enter":()=>this.editor.commands.insertContent({type:this.name})};
  },
});

export const ParagraphLayout=Extension.create({
  name:"paragraphLayout",
  addGlobalAttributes() {
    return [{types:["paragraph","heading"],attributes:{
      leading:{
        default:null,
        parseHTML:el=>lineOptions.includes(+el.style.lineHeight) ? +el.style.lineHeight : null,
        renderHTML:a=>a.leading ? {style:"line-height: "+a.leading} : {},
      },
      after:{
        default:null,
        parseHTML:el=>gapOptions.includes(parseFloat(el.style.marginBottom)) ? parseFloat(el.style.marginBottom) : null,
        renderHTML:a=>a.after!=null ? {style:"margin-bottom: "+a.after+"pt"} : {},
      },
      indent:{
        default:0,
        parseHTML:el=>Math.max(0,Math.min(6,Math.round((parseFloat(el.style.marginLeft)||0)/18))),
        renderHTML:a=>a.indent ? {style:"margin-left: "+a.indent*18+"pt"} : {},
      },
    }}];
  },
});

export function WordLayout({editor,locale,page,update}:{
  editor:Editor; locale:Locale; page:PageSetup; update:(value:Partial<PageSetup>)=>void;
}) {
  const t=translations[locale];
  const active=editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph");
  function apply(attrs:Record<string,number|null>) {
    editor.chain().focus().updateAttributes("paragraph",attrs).updateAttributes("heading",attrs).run();
  }
  return <>
    <ToolRow>
      <label>{t.officeLeading} <select className={fieldStyle} value={active.leading ?? ""}
        onChange={e=>apply({leading:+e.target.value || null})}>
        <option value="">—</option>{lineOptions.map(n=><option key={n}>{n}</option>)}
      </select></label>
      <label>{t.officeAfter} <select className={fieldStyle} value={active.after ?? ""}
        onChange={e=>apply({after:e.target.value==="" ? null : +e.target.value})}>
        <option value="">—</option>{gapOptions.map(n=><option key={n} value={n}>{n} pt</option>)}
      </select></label>
      <Tool title={t.officeOutdent} disabled={!active.indent} onClick={()=>apply({indent:active.indent-1})}><IndentDecrease/></Tool>
      <Tool title={t.officeIndent} disabled={active.indent>=6} onClick={()=>apply({indent:(active.indent || 0)+1})}><IndentIncrease/></Tool>
      <Tool title={t.officeBreak} disabled={editor.isActive("table")}
        onClick={()=>editor.chain().focus().insertContent({type:"pageBreak"}).run()}><SeparatorHorizontal/>{t.officeBreak}</Tool>
    </ToolRow>
    <ToolRow>
      <select aria-label={t.officePaper} className={fieldStyle} value={page.paper} onChange={e=>update({paper:e.target.value as PageSetup["paper"]})}>
        <option>A4</option><option>Letter</option>
      </select>
      <select aria-label={t.officeOrientation} className={fieldStyle} value={+page.landscape} onChange={e=>update({landscape:!!+e.target.value})}>
        <option value={0}>{t.officePortrait}</option><option value={1}>{t.officeLandscape}</option>
      </select>
      <label>{t.officeMargins} <select className={fieldStyle} value={page.margin} onChange={e=>update({margin:+e.target.value})}>
        {[12,20,25,32].map(n=><option key={n} value={n}>{n} mm</option>)}
      </select></label>
      <label className="flex items-center gap-1"><input type="checkbox" checked={page.numbered}
        onChange={e=>update({numbered:e.target.checked})}/>{t.officeNumbers}</label>
      {(["header","footer"] as const).map(key=>{
        const label=key==="header" ? t.officeHeader : t.officeFooter;
        return <input key={key} aria-label={label} placeholder={label} maxLength={160} className={fieldStyle+" w-32 flex-auto"}
          value={page[key]} onChange={e=>update({[key]:e.target.value})}/>;
      })}
    </ToolRow>
  </>;
}
