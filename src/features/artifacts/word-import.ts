import JSZip from "jszip";
import { DOMParser, parseHTML } from "linkedom";
import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";
import { wordFonts } from "./word-source";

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
  const result = await mammoth.convertToHtml({buffer},{
    styleMap:["u => u","strike => s"],convertImage:mammoth.images.imgElement(async()=>({src:""})),
  });
  const safe = sanitizeHtml(result.value,{allowedTags:[...sanitizeHtml.defaults.allowedTags,"u","s"]});
  const xml = await (await JSZip.loadAsync(buffer)).file("word/document.xml")?.async("string");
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
  return "<article>"+document.body.innerHTML+"</article>";
}
