"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { Highlight } from "@tiptap/extension-highlight";
import { TextAlign } from "@tiptap/extension-text-align";
import { TableKit } from "@tiptap/extension-table";
import DOMPurify from "dompurify";
import { Download, Printer, Search } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { WordGraphic, baselineMarks, CellShade, printGraphics } from "./WordGraphic";
import { PageBreak, ParagraphLayout } from "./WordLayout";
import { pageSetup, pageSize, wordArticle, wordHtml } from "../word-source";
import { exportArtifactBinaryApi } from "../api";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { ArtifactWordRibbon } from "./ArtifactWordRibbon";
import styles from "./word.module.css";

function clean(html: string) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ["figure","sup","sub","p","div","h1","h2","h3","h4","h5","h6","ul","ol","li","strong","em","b","i","u","s","del","a",
      "blockquote","code","pre","span","mark","br","hr","table","tbody","thead","tfoot","tr","td","th","col","colgroup"],
    ALLOWED_ATTR: ["data-office","href","style","start","colspan","rowspan","colwidth","data-color","data-page-break"],
    ALLOW_DATA_ATTR: false,
  }).replace(/style="[^"]*(?:url\s*\(|@import)[^"]*"/gi, "");
}

interface Props {
  code: string;
  locale: Locale;
  title: string;
  onChangeCode: (code: string) => void;
}

export function ArtifactWord({ code, title, locale, onChangeCode }: Props) {
  const t = translations[locale];
  const last = useRef(code);
  const page=pageSetup(code);
  const [width,height]=pageSize(page);
  const [initial] = useState(() => clean(wordHtml(code)));
  const [zoom, setZoom] = useState(100);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState(false);
  const [matchCase,setMatchCase]=useState(false);
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [matches, setMatches] = useState<number>();
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false }, undoRedo: false }),
      WordGraphic, CellShade, ...baselineMarks, PageBreak, ParagraphLayout, TextStyleKit, Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading","paragraph"] }),
      TableKit.configure({ table: { resizable: true, allowTableNodeSelection: true } }),
    ],
    content: initial, immediatelyRender: false, shouldRerenderOnTransaction: true,
    editorProps: { transformPastedHTML: clean, attributes: { "aria-label": t.studioDocs, role: "textbox" } },
    onUpdate: ({ editor }) => {
      last.current = wordArticle(editor.getHTML(),pageSetup(last.current));
      onChangeCode(last.current);
      setMatches(undefined);
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed || last.current === code) return;
    const pos = editor.state.selection.from;
    last.current = code;
    editor.commands.setContent(clean(wordHtml(code)), { emitUpdate: false });
    editor.commands.setTextSelection(Math.min(pos, editor.state.doc.content.size));
    setMatches(undefined);
  }, [editor, code]);

  if (!editor) return null;
  const headings: { name: string; pos: number }[] = [];
  editor.state.doc.descendants((node,pos) => {
    if (node.type.name === "heading") headings.push({ name: node.textContent, pos: pos+1 });
  });
  const words = editor.getText().match(/\S+/g)?.length ?? 0;

  function locate(mode: "next"|"one"|"all") {
    if (!find || !editor) return;
    const { doc, selection, tr } = editor.state;
    const hits: { from: number; to: number }[] = [];
    doc.descendants((node,pos) => {
      if (!node.isTextblock) return;
      // Inline marks split text nodes, but do not take up a document position.
      const content=node.textBetween(0,node.content.size,"","\n");
      const pattern=new RegExp(find.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&"),matchCase ? "g" : "gi");
      for (const match of content.matchAll(pattern)) {
        const from=pos+1+match.index;
        hits.push({from,to:from+match[0].length});
      }
      return false;
    });
    const current=hits.find(h=>h.from===selection.from && h.to===selection.to);
    if (mode==="one" && current) {
      editor.view.dispatch(tr.insertText(replace,current.from,current.to));
      editor.commands.focus();
      setMatches(hits.length-1);
      return;
    }
    if (hits.length && mode==="all") {
      for (const { from,to } of hits.reverse()) tr.insertText(replace,from,to);
      editor.view.dispatch(tr);
      setMatches(0);
      return;
    } else if (hits.length) {
      const target = hits.find(h => h.from >= selection.to) ?? hits[0];
      editor.chain().focus().setTextSelection(target).scrollIntoView().run();
    }
    setMatches(hits.length);
  }

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const blob = await exportArtifactBinaryApi({ format: "docx", title: title.slice(0,180), content: code });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = title.replace(/\.docx$/i, "") + ".docx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  function print() {
    if (!editor) return;
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;left:-200vw;width:794px;height:1123px;border:0";
    document.body.appendChild(frame);
    const doc = frame.contentDocument!;
    const style = doc.createElement("style");
    const cssText=(value:string)=>'"'+Array.from(value,c=>"\\"+c.codePointAt(0)!.toString(16)+" ").join("")+'"';
    style.textContent = "@page{size:"+width+"mm "+height+"mm;margin:"+page.margin+"mm;"+
      "@top-left{content:"+cssText(page.header)+"}@bottom-left{content:"+cssText(page.footer)+"}"+
      (page.numbered ? "@bottom-right{content:counter(page)}" : "")+"}div[data-page-break]{break-after:page}body{font:11pt/1.55 Arial;color:#202a3b}h1,h2{color:#173f70;break-after:avoid}table{border-collapse:collapse;width:100%}td,th{padding:6px;border:1px solid #aab5c5}tr{break-inside:avoid}pre{white-space:pre-wrap}";
    doc.head.append(style);
    doc.body.innerHTML = clean(editor.getHTML());
    printGraphics(doc);
    void Promise.allSettled(Array.from(doc.images,img=>img.decode())).then(()=>frame.contentWindow?.print());
    setTimeout(() => frame.remove(), 30000);
  }

  return <div className="flex h-full flex-col" onKeyDown={e=>{
    if ((e.ctrlKey || e.metaKey) && ["f","h"].includes(e.key.toLowerCase())) {
      e.preventDefault(); e.stopPropagation();
      const {from,to}=editor.state.selection;
      if (from!==to) setFind(editor.state.doc.textBetween(from,to," "));
      setSearch(true); setMatches(undefined);
      const root=e.currentTarget;
      requestAnimationFrame(()=>root.querySelector<HTMLInputElement>('input[type="search"]')?.select());
    }
    if (e.key==="Escape" && search) { e.stopPropagation(); setSearch(false); editor.commands.focus(); }
  }}>
    <ArtifactWordRibbon budget={6000000-code.length} editor={editor} locale={locale} page={page} update={patch=>{
      last.current=wordArticle(editor.getHTML(),{...page,...patch});
      onChangeCode(last.current);
    }}/>
    {search && <ToolRow>
      <input autoFocus type="search" className={fieldStyle+" w-24 flex-1"} placeholder={t.studioSearch}
        value={find} onChange={e => { setFind(e.target.value); setMatches(undefined); }}
        onKeyDown={e => { if (e.key === "Enter") locate("next"); }}/>
      <input className={fieldStyle+" w-24 flex-1"} placeholder={t.officeReplace}
        value={replace} onChange={e => setReplace(e.target.value)}/>
      <Tool title={t.officeMatchCase} aria-pressed={matchCase} onClick={()=>{setMatchCase(!matchCase);setMatches(undefined);}}>Aa</Tool>
      <span aria-live="polite">{matches}</span>
      <Tool title={t.studioNextItem} onClick={() => locate("next")}>{t.studioNextItem}</Tool>
      <Tool title={t.officeReplaceOne} onClick={()=>locate("one")}>{t.officeReplaceOne}</Tool>
      <Tool title={t.officeReplaceAll} onClick={() => locate("all")}>{t.officeReplaceAll}</Tool>
    </ToolRow>}
    <div className="min-h-0 flex-1 overflow-auto bg-[var(--bg-secondary)] p-3">
      <div className={styles.paper+" mx-auto shadow-md"} style={{ zoom: zoom/100, width: "min(100%,"+width+"mm)", aspectRatio: width+"/"+height, padding: "min("+page.margin+"mm,"+page.margin*100/width+"%)" }}
        onClick={e => { if (e.target === e.currentTarget) editor.commands.focus("end"); }}>
        {page.header && <header contentEditable={false}>{page.header}</header>}
        <EditorContent editor={editor}/>
        {(page.footer || page.numbered) && <footer>{page.footer}{page.numbered && <span className="ml-auto">1</span>}</footer>}
      </div>
    </div>
    <ToolRow>
      <Tool title={t.studioSearch} aria-pressed={search} onClick={() => setSearch(!search)}><Search/></Tool>
      <select aria-label={t.studioOutline} className={fieldStyle+" max-w-32"} value=""
        onChange={e => editor.chain().focus().setTextSelection(+e.target.value).scrollIntoView().run()}>
        <option value="" disabled>{t.studioOutline}</option>
        {headings.map(h => <option key={h.pos} value={h.pos}>{h.name}</option>)}
      </select>
      <span className="text-[11px] text-[var(--text-secondary)]">{words} {t.studioWords} · {Math.ceil(words/220)} {t.studioMinutes.toLowerCase()}</span>
      <select aria-label={t.studioZoom} value={zoom} onChange={e => setZoom(+e.target.value)} className={"ml-auto "+fieldStyle}>
        {[60,75,90,100,125,150,200].map(z => <option key={z} value={z}>{z}%</option>)}
      </select>
      <Tool title={t.officePrint} onClick={print}><Printer/>PDF</Tool>
      <Tool title="DOCX" disabled={busy} onClick={download}><Download/>DOCX</Tool>
      {failed && <span role="alert">{t.studioDownloadError}</span>}
    </ToolRow>
  </div>;
}
