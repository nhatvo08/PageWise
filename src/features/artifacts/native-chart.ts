import { colIndexToLetter, parseCellRef } from "./formula";
import { anchor, chartSchemaOffice, palette, xmlText, type ChartData } from "./office-graphic";

export const drawingNs="http://schemas.openxmlformats.org/drawingml/2006/";
export const relationNs="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const fill=(color:string)=>`<a:solidFill><a:srgbClr val="${color.slice(1)}"/></a:solidFill>`;
function cache(values:(string|number)[]) {
  return `<c:ptCount val="${values.length}"/>`+values.map((v,i)=>v===""?"":`<c:pt idx="${i}"><c:v>${xmlText(v)}</c:v></c:pt>`).join("");
}

// Excel references real worksheet cells. Word and PowerPoint use an embedded workbook.
export function chartPart(chart:ChartData,sheet?:string) {
  const [header,...rows]=chart.data;
  const start=sheet && chart.range ? parseCellRef(chart.range.split(":")[0]) : null;
  const name=xmlText((sheet ?? "Data").replaceAll("'","''"));
  const ref=(c:number,heading=false)=>{
    const letter="$"+colIndexToLetter((start?.col ?? 0)+c)+"$";
    const first=(start?.row ?? 0)+1;
    return `<c:f>'${name}'!${letter}${heading ? first : (first+1)+":"+letter+(first+rows.length)}</c:f>`;
  };
  const pie=chart.kind==="pie", line=chart.kind==="line", bar=chart.kind==="bar";
  const type=pie?"pieChart":line?"lineChart":chart.kind==="area"?"areaChart":"barChart";
  const options=type==="barChart" ? `<c:barDir val="${bar?"bar":"col"}"/><c:grouping val="clustered"/>`
    : pie ? "" : '<c:grouping val="standard"/>';
  const colors=[chart.color,...palette.slice(1)];
  const detached=!!sheet && !chart.range;
  function values(items:(number|string)[],c:number,numeric=false) {
    const prefix=numeric?"num":"str";
    const content=(numeric?"<c:formatCode>General</c:formatCode>":"")+cache(items);
    if (detached) return "<c:"+prefix+"Lit>"+content+"</c:"+prefix+"Lit>";
    return "<c:"+prefix+"Ref>"+ref(c)+"<c:"+prefix+"Cache>"+content+"</c:"+prefix+"Cache></c:"+prefix+"Ref>";
  }
  const series=header.slice(1,pie?2:undefined).map((title,i)=>{
    const color=fill(colors[i]);
    const paint=line?`<a:ln w="28575">${color}</a:ln>`:color;
    const points=pie ? rows.map((_,r)=>`<c:dPt><c:idx val="${r}"/><c:spPr>${fill(colors[r%6])}</c:spPr></c:dPt>`).join(""):"";
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>
      <c:tx>${detached ? "<c:v>"+xmlText(title)+"</c:v>" :
        "<c:strRef>"+ref(i+1,true)+"<c:strCache>"+cache([title])+"</c:strCache></c:strRef>"}</c:tx>
      <c:spPr>${paint}</c:spPr>${line?'<c:marker><c:symbol val="circle"/><c:size val="5"/></c:marker>':""}${points}
      <c:cat>${values(rows.map(r=>r[0]),0)}</c:cat>
      <c:val>${values(rows.map(r=>r[i+1]),i+1,true)}</c:val>
    </c:ser>`;
  }).join("");
  const axes=pie?"":`<c:catAx><c:axId val="101"/><c:scaling><c:orientation val="minMax"/></c:scaling>
    <c:delete val="0"/><c:axPos val="${bar?"l":"b"}"/><c:tickLblPos val="low"/><c:crossAx val="102"/><c:crosses val="autoZero"/></c:catAx>
    <c:valAx><c:axId val="102"/><c:scaling><c:orientation val="minMax"/></c:scaling>
    <c:delete val="0"/><c:axPos val="${bar?"b":"l"}"/><c:majorGridlines/><c:crossAx val="101"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
  const labels=chart.labels ? `<c:dLbls><c:showLegendKey val="0"/><c:showVal val="${pie?0:1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pie?1:0}"/></c:dLbls>`:"";
  const title=chart.title ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr sz="1400" b="1"/><a:t>${xmlText(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` : '<c:autoTitleDeleted val="1"/>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <c:chartSpace xmlns:c="${drawingNs}chart" xmlns:a="${drawingNs}main" xmlns:r="${relationNs}">
    <c:chart>${title}<c:plotArea><c:layout/><c:${type}>${options}<c:varyColors val="${pie?1:0}"/>${series}${labels}
      ${pie?"":'<c:axId val="101"/><c:axId val="102"/>'}</c:${type}>${axes}</c:plotArea>
      ${chart.legend?'<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>':""}
      <c:plotVisOnly val="1"/><c:dispBlanksAs val="zero"/></c:chart>
    ${sheet?"":'<c:externalData r:id="rIdData"><c:autoUpdate val="0"/></c:externalData>'}
  </c:chartSpace>`;
}

export const tags=(el:Element|undefined,tag:string)=>Array.from(el?.getElementsByTagName(tag) ?? []);
export const first=(el:Element|undefined,tag:string)=>el?.getElementsByTagName(tag)[0];
export const attr=(el:Element|undefined,tag:string,key="val")=>first(el,tag)?.getAttribute(key);
function points(el?:Element) {
  const values:string[]=[];
  for (const point of tags(el,"c:pt")) {
    const i=Number(point.getAttribute("idx"));
    if (Number.isInteger(i) && i>=0 && i<200) values[i]=first(point,"c:v")?.textContent ?? "";
  }
  return values;
}
export function readChart(root:Element, sheet?:string) {
  const area=first(root,"c:plotArea");
  const series=tags(area,"c:ser");
  const kind=first(area,"c:pieChart") ? "pie" : first(area,"c:lineChart") ? "line" :
    first(area,"c:areaChart") ? "area" : first(area,"c:barChart") ? attr(area,"c:barDir")==="bar"?"bar":"column" : null;
  if (!kind || !series.length || series.length>6) return;
  const cat=first(series[0],"c:cat");
  const labels=points(cat);
  const names=series.map((s,i)=>first(first(s,"c:tx"),"c:v")?.textContent || "Series "+(i+1));
  const vals=series.map(s=>points(first(s,"c:val")));
  const length=Math.max(labels.length,...vals.map(v=>v.length));
  const data=[["",...names],...Array.from({length},(_,r)=>[labels[r] ?? String(r+1),...vals.map(v=>v[r]?Number(v[r]):"")])];
  const title=tags(first(root,"c:title"),"a:t").map(t=>t.textContent).join("");
  const rgb=attr(series[0],"a:srgbClr");
  const source=first(cat,"c:f")?.textContent?.replaceAll("$","") ?? "";
  const ref=parseCellRef(source.split("!").at(-1)!.split(":")[0]);
  const sameSheet=source.slice(0,source.lastIndexOf("!")).replace(/^'|'$/g,"").replaceAll("''","'")===sheet;
  const adjacent=series.every((s,i)=>{
    const formula=first(first(s,"c:val"),"c:f")?.textContent?.replaceAll("$","") ?? "";
    return ref && formula===source.slice(0,source.lastIndexOf("!")+1)+anchor(ref.row,ref.col+i+1)+":"+anchor(ref.row+length-1,ref.col+i+1);
  });
  const range=ref && ref.row>0 && sameSheet && adjacent ?
    anchor(ref.row-1,ref.col)+":"+anchor(ref.row+length-1,ref.col+series.length) : undefined;
  return chartSchemaOffice.safeParse({kind,title,legend:!!first(root,"c:legend"),data,range,
    labels:["1","true"].includes(attr(area,kind==="pie"?"c:showPercent":"c:showVal") ?? ""),
    color:rgb && /^[a-f0-9]{6}$/i.test(rgb) ? "#"+rgb : palette[0]}).data;
}
