import { parseHTML } from "linkedom";
import sanitizeHtml from "sanitize-html";
import {
  AlignmentType, Document, Header, Footer, PageNumber, PageBreak, PageOrientation, ExternalHyperlink, HeadingLevel, Packer, Paragraph, Table, TableCell,
  TableRow, TextRun, WidthType, type IRunOptions, type ParagraphChild,
} from "docx";
import { extractFigures } from "./word-graphics";
import { pageSize, pageSetup, gapOptions, lineOptions, wordColor, wordFonts, wordHtml } from "./word-source";

const children = (node: Node) => Array.from(node.childNodes);
const tag = (node: Node) => node.nodeName.toLowerCase();
const headings = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const align = { left: AlignmentType.LEFT, right: AlignmentType.RIGHT, center: AlignmentType.CENTER,
  justify: AlignmentType.JUSTIFIED };

function runs(node: Node, inherited: IRunOptions = {}): ParagraphChild[] {
  if (node.nodeType === 3) return [new TextRun({ ...inherited, text: node.textContent ?? "" })];
  if (node.nodeType !== 1) return [];
  const el = node as HTMLElement;
  const kind = tag(node);
  if (kind === "br") return [new TextRun({ break: 1 })];
  if (kind === "a") {
    const link = el.getAttribute("href") ?? "";
    if (/^(https?:\/\/|mailto:)/i.test(link)) {
      return [new ExternalHyperlink({ link, children: [new TextRun({
        ...inherited, text: el.textContent || link, color: "1D60B1", underline: {},
      })] })];
    }
  }
  const size = parseFloat(el.style.fontSize);
  const font = el.style.fontFamily?.replace(/["']/g,"");
  const next: IRunOptions = {
    ...inherited,
    ...(["strong","b"].includes(kind) && { bold: true }),
    ...(["em","i"].includes(kind) && { italics: true }),
    ...(kind==="sup" && {superScript:true}),
    ...(kind==="sub" && {subScript:true}),
    ...(kind === "u" && { underline: {} }),
    ...(["del","s"].includes(kind) && { strike: true }),
    ...(kind === "mark" && { shading: { fill: "FDE68A" } }),
    ...(kind === "code" && { font: "Courier New" }),
    ...(wordFonts.includes(font) && { font }),
    ...(size >= 6 && size <= 96 && { size: Math.round(size * (el.style.fontSize.endsWith("px") ? 1.5 : 2)) }),
    ...(wordColor(el.style.color ?? "") && { color: wordColor(el.style.color)?.slice(1) }),
  };
  return children(node).flatMap(child => runs(child,next));
}

function blocks(root: Element, depth = 0): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  for (const node of children(root)) {
    const name = tag(node);
    const el = node as HTMLElement;
    if (node.nodeType === 3 && !node.textContent?.trim()) continue;
    if (name==="div" && el.hasAttribute("data-page-break")) {
      out.push(new Paragraph({children:[new PageBreak()]}));
    } else if (["div","article","section"].includes(name)) {
      out.push(...blocks(el,depth));
    } else if (name === "table") {
      const rows = Array.from(el.querySelectorAll("tr")).filter(tr => tr.closest("table") === el).map(tr => {
        const cells = Array.from(tr.children).map(cell => {
          const content = blocks(cell,depth);
          return new TableCell({
            children: content.length ? content : [new Paragraph("")],
            ...((tag(cell)==="th" || wordColor((cell as HTMLElement).style.backgroundColor ?? "")) && {
              shading:{fill:wordColor((cell as HTMLElement).style.backgroundColor ?? "")?.slice(1) ?? "E7EFFB"},
            }),
            rowSpan: Math.max(1,Math.min(100,Number(cell.getAttribute("rowspan"))||1)),
            columnSpan: Math.max(1,Math.min(100,Number(cell.getAttribute("colspan"))||1)),
          });
        });
        return new TableRow({ children: cells, ...(tr.children.length>0 && Array.from(tr.children).every(c=>tag(c)==="th") && {tableHeader:true}) });
      });
      if (rows.length) out.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
    } else if (name === "ol" || name === "ul") {
      let index = Math.max(1, Number(el.getAttribute("start")) || 1);
      for (const item of Array.from(el.children)) {
        const parts = children(item);
        const nested = (child: Node) => ["ol","ul"].includes(tag(child));
        out.push(new Paragraph({
          ...(name === "ul" ? { bullet: { level: Math.min(depth,8) } } : { indent: { left: (depth+1)*480 } }),
          children: [...(name === "ol" ? [new TextRun(index++ + ". ")] : []),
            ...parts.filter(c => !nested(c)).flatMap(c => runs(c))],
        }));
        for (const child of parts.filter(nested)) {
          const wrapper = el.ownerDocument.createElement("div");
          wrapper.appendChild(child.cloneNode(true));
          out.push(...blocks(wrapper,depth+1));
        }
      }
    } else {
      const level = /^h[1-6]$/.test(name) ? +name[1] : 0;
      const alignment = el.style?.textAlign;
      const line=Number(el.style?.lineHeight), gap=parseFloat(el.style?.marginBottom);
      const indent=Math.min(108,Math.max(0,parseFloat(el.style?.marginLeft)||0));
      out.push(new Paragraph({
        ...(level > 0 && { heading: headings[level-1] }),
        alignment: align[alignment as keyof typeof align] ?? AlignmentType.LEFT,
        spacing: { after: gapOptions.includes(gap) ? gap*20 : 140, line: lineOptions.includes(line) ? Math.round(line*240) : 340 },
        ...(indent>0 && {indent:{left:Math.round(indent*20)}}),
        ...(name === "blockquote" && { indent: { left: 480 } }),
        children: name === "hr" ? [new TextRun({ text: "─".repeat(42), color: "B2BBCA" })] :
          name === "pre" ? (node.textContent ?? "").split("\n").map((text,i) => new TextRun({ text, font: "Courier New", break: i ? 1 : 0 })) :
          runs(node, level ? { bold: true, color: "173F70", size: [52,36,28,24,22,22][level-1] } : {}),
      }));
    }
  }
  return out;
}

export async function exportWord(title: string, source: string) {
  const html = sanitizeHtml(wordHtml(source), {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "mark","s","u","sup","sub","figure"],
    allowedAttributes: { "*": ["style"], a: ["href"], figure:["data-office"], div:["data-page-break"], td: ["colspan","rowspan"], th: ["colspan","rowspan"], ol: ["start"] },
    allowedSchemes: ["http","https","mailto"],
  });
  const { document } = parseHTML("<html><body>" + html + "</body></html>");
  const page=pageSetup(source);
  const margin=Math.round(page.margin*1440/25.4);
  const embed=extractFigures(document);
  const buffer=await Packer.toBuffer(new Document({
    title,
    styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections: [{
      properties: { page: {
        size:{width:page.paper==="Letter" ? 12240 : 11906,height:page.paper==="Letter" ? 15840 : 16838,
          orientation:page.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT},
        margin:{top:margin,left:margin,right:margin,bottom:margin,header:Math.round(margin/2),footer:Math.round(margin/2)},
      }},
      ...(page.header && {headers:{default:new Header({children:[new Paragraph(page.header)]})}}),
      ...((page.footer || page.numbered) && {footers:{default:new Footer({children:[new Paragraph({
        children:[new TextRun(page.footer),...(page.numbered ? [new TextRun({children:["  ",PageNumber.CURRENT]})] : [])],
      })]})}}),
      children: blocks(document.body) }],
  }));
  return embed(buffer,(pageSize(page)[0]-2*page.margin)*96/25.4);
}
