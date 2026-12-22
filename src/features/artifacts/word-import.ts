import { prepareWordDrawings } from "./word-graphics";
import { DOMParser, parseHTML } from "linkedom";
import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";
import { wordArticle, pageSetup, gapOptions, lineOptions, wordFonts } from "./word-source";

function runStyle(run:Element) {
  const value = (tag:string, attr="val") => run.getElementsByTagName("w:"+tag)[0]?.getAttribute("w:"+attr);
  const color = value("color");
  const font = value("rFonts","ascii");
  const size = Number(value("sz"))/2;
  const fill = value("shd","fill");
  return {
    css:[
      color && /^[a-f\d]{6}$/i.test(color) && "color: #"+color,
      size>=6 && size<=96 && "font-size: "+size+"pt",
      font && wordFonts.includes(font) && "font-family: "+font,
    ].filter(Boolean).join("; "),
    highlight:fill && /^[a-f\d]{6}$/i.test(fill) ? "#"+fill : value("highlight")==="yellow" ? "#fde68a" : undefined,
  };
}

// Mammoth handles structure, lists and hyperlinks. Recover direct formatting
// only where the rendered text and the corresponding OOXML runs agree.
function decorate(block:Element, paragraph:Element) {
  const align = paragraph.getElementsByTagName("w:jc")[0]?.getAttribute("w:val");
  if (align && ["left","right","center","both"].includes(align)) {
    block.setAttribute("style","text-align: "+(align==="both"?"justify":align));
  }
  const layout=(tag:string,key:string)=>Number(paragraph.getElementsByTagName("w:"+tag)[0]?.getAttribute("w:"+key) ?? NaN);
  const line=layout("spacing","line")/240, gap=layout("spacing","after")/20, indent=layout("ind","left")/20;
  const css=[block.getAttribute("style"),lineOptions.includes(line) && "line-height: "+line,
    gapOptions.includes(gap) && "margin-bottom: "+gap+"pt",indent>0 && indent<=108 && "margin-left: "+indent+"pt"];
  if (css.some(Boolean)) block.setAttribute("style",css.filter(Boolean).join("; "));
  const runs = Array.from(paragraph.getElementsByTagName("w:r")).map(run=>({
    text:Array.from(run.getElementsByTagName("w:t")).map(n=>n.textContent).join(""),...runStyle(run),
  })).filter(r=>r.text);
  if (!runs.length || runs.map(r=>r.text).join("")!==block.textContent) return;
  const doc = block.ownerDocument;
  const walker = doc.createTreeWalker(block,4);
  const nodes:Node[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let index=0, offset=0;
  for (const node of nodes) {
    let rest = node.textContent ?? "";
    const fragment = doc.createDocumentFragment();
    while (rest && index<runs.length) {
      const run = runs[index];
      const len = Math.min(rest.length,run.text.length-offset);
      let part: Node = doc.createTextNode(rest.slice(0,len));
      if (run.css) {
        const span = doc.createElement("span");
        span.setAttribute("style",run.css);
        span.appendChild(part);
        part=span;
      }
      if (run.highlight) {
        const mark = doc.createElement("mark");
        mark.setAttribute("data-color",run.highlight);
        mark.setAttribute("style","background-color: "+run.highlight);
        mark.appendChild(part);
        part=mark;
      }
      fragment.appendChild(part);
      rest=rest.slice(len);
      offset+=len;
      if (offset===run.text.length) { index++; offset=0; }
    }
    if (node.textContent) node.parentNode?.replaceChild(fragment,node);
  }
}

export async function readWord(buffer:Buffer) {
  const {buffer:prepared,zip,xml,restore}=await prepareWordDrawings(buffer);
  const result = await mammoth.convertToHtml({buffer:prepared},{
    styleMap:["u => u","strike => s","br[type='page'] => br.pw-break:fresh"],convertImage:mammoth.images.imgElement(async()=>({src:""})),
  });
  const safe = sanitizeHtml(result.value,{allowedTags:[...sanitizeHtml.defaults.allowedTags,"u","s"],
    allowedAttributes:{...sanitizeHtml.defaults.allowedAttributes,br:["class"],td:["colspan","rowspan"],th:["colspan","rowspan"]}});
  if (!xml || xml.length>8_000_000) return "<article>"+safe+"</article>";
  const root = new DOMParser().parseFromString(xml,"text/xml").documentElement as unknown as Element;
  const {document} = parseHTML("<html><body>"+safe+"</body></html>");
  const paragraphs = Array.from(root.getElementsByTagName("w:p")).map(p=>({
    p,text:Array.from(p.getElementsByTagName("w:t")).map(t=>t.textContent).join(""),
  })).filter(item=>item.text);
  let at=0;
  for (const block of document.body.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li")) {
    for (let i=at;i<Math.min(paragraphs.length,at+10);i++) {
      if (paragraphs[i].text!==block.textContent) continue;
      decorate(block,paragraphs[i].p);
      at=i+1;
      break;
    }
  }
  for (const mark of document.body.querySelectorAll("br.pw-break")) {
    const br=document.createElement("div");
    br.setAttribute("data-page-break","true");
    if (mark.parentElement?.tagName==="P" && mark.parentElement.childNodes.length===1) mark.parentElement.replaceWith(br);
    else mark.replaceWith(br);
  }
  const page=pageSetup("");
  const size=root.getElementsByTagName("w:pgSz")[0];
  page.landscape=size?.getAttribute("w:orient")==="landscape";
  if (Number(size?.getAttribute(page.landscape?"w:h":"w:w"))===12240) page.paper="Letter";
  const left=Number(root.getElementsByTagName("w:pgMar")[0]?.getAttribute("w:left"))*25.4/1440;
  if ([12,20,25,32].includes(Math.round(left))) page.margin=Math.round(left);
  for (const key of ["header","footer"] as const) {
    const part=await zip.file("word/"+key+"1.xml")?.async("string");
    if (!part || part.length>500000) continue;
    const doc=new DOMParser().parseFromString(part,"text/xml").documentElement as unknown as Element;
    page[key]=Array.from(doc.getElementsByTagName("w:t")).map(t=>t.textContent).join("").trimEnd().slice(0,160);
    if (key==="footer") page.numbered=Array.from(doc.getElementsByTagName("w:instrText")).some(t=>/\bPAGE\b/.test(t.textContent ?? ""));
  }
  const cells=Array.from(root.getElementsByTagName("w:tc")).filter(c=>
    !Array.from(c.getElementsByTagName("w:vMerge")).some(v=>v.getAttribute("w:val")!=="restart"));
  Array.from(document.body.querySelectorAll("td,th")).forEach((cell,i)=>{
    const shade=cells[i]?.getElementsByTagName("w:tcPr")[0]?.getElementsByTagName("w:shd")[0]?.getAttribute("w:fill");
    if (shade && /^[a-f0-9]{6}$/i.test(shade)) cell.setAttribute("style","background-color: #"+shade);
  });
  return wordArticle(restore(document.body.innerHTML),page);
}
