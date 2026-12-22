import { z } from "zod";
import { colIndexToLetter, parseCellRef } from "./formula";

export const kinds=["column","bar","line","area","pie"] as const;
export const palette=["#2563eb","#0d9488","#f59e0b","#9333ea","#e11d48","#0284c7"];
export const chartSchemaOffice=z.object({
  kind:z.enum(kinds), title:z.string().max(160), color:z.string().regex(/^#[a-fA-F0-9]{6}$/),
  legend:z.boolean(), labels:z.boolean(),
  data:z.array(z.array(z.union([z.string().max(256),z.number().finite()])).min(2).max(7)).min(2).max(201),
  range:z.string().regex(/^[A-Z]{1,2}\d{1,5}:[A-Z]{1,2}\d{1,5}$/).optional(),
}).refine(chart=>chart.data.every((row,i)=>row.length===chart.data[0].length &&
  (!i || row.slice(1).every(v=>typeof v==="number" || v===""))));
export const graphicSchema=z.union([chartSchemaOffice,z.object({
  kind:z.literal("image"),alt:z.string().max(200),
  src:z.string().max(4_000_000).regex(/^data:image\/(png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[a-z0-9+/]+=*$/i),
})]);
export type ChartData=z.infer<typeof chartSchemaOffice>;
export type Graphic=z.infer<typeof graphicSchema>;
export const boxSchema=z.object({
  graphic:graphicSchema,w:z.number().min(1).max(8192),h:z.number().min(1).max(8192),
  x:z.number().min(0).max(1000000),y:z.number().min(0).max(1000000),
});
export type Box=z.infer<typeof boxSchema>;
export const anchor=(r:number,c:number)=>colIndexToLetter(c)+(r+1);

export function graphicBox(graphic:Graphic,w=480,h=288):Box {
  return {graphic,w,h,x:0,y:0};
}
export function defaultChart(vi:boolean):ChartData {
  return {kind:"column",title:vi?"Doanh thu":"Revenue",color:palette[0],legend:true,labels:false,
    data:[[vi?"Quý":"Quarter","2025","2026"],["Q1",21,32],["Q2",36,44],["Q3",28,39],["Q4",52,63]]};
}
export function chartRows(rows:string[][]) {
  if (rows.length<2 || rows.length>201 || rows[0].length<2 || rows[0].length>7) return;
  const data=rows.map((row,i)=>row.map((v,j)=>i && j && v.trim() ? Number(v) : v.trim()));
  const result=chartSchemaOffice.safeParse({...defaultChart(false),data});
  return result.success && data.some((r,i)=>i && r.slice(1).some(v=>typeof v==="number")) ? result.data.data : undefined;
}
export function fromRange(range:string,read:(row:number,col:number)=>string) {
  const [a,b]=range.split(":").map(parseCellRef);
  if (!a || !b || b.row-a.row>200 || b.col-a.col>6 || a.row>=b.row || a.col>=b.col) return;
  // Once linked, a cleared cell or a formula error should leave a blank
  // point instead of resurrecting the chart's previous cached values.
  return Array.from({length:b.row-a.row+1},(_,r)=>Array.from({length:b.col-a.col+1},(_,c)=>{
    const value=read(a.row+r,a.col+c);
    if (!r || !c) return value.slice(0,256);
    return value.trim() && Number.isFinite(+value) ? +value : "";
  }));
}

export const xmlText=(value:unknown)=>String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"")
  .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");

export function decodeBox(raw:string) {
  try { return boxSchema.safeParse(JSON.parse(raw)).data; } catch { return undefined; }
}
export function wordFigure(box:Box) {
  return '<figure data-office="'+xmlText(JSON.stringify(box))+'"></figure>';
}
export function previewUrl(graphic:Graphic) {
  if (graphic.kind==="image") return graphic.src;
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(chartSvg(graphic));
}

function chartSvg(chart:ChartData) {
  const [header,...rows]=chart.data;
  const colors=[chart.color,...palette.slice(1)];
  const parts:string[]=[];
  const text=(x:number,y:number,label:unknown,anchor="middle",size=14,max=24)=>{
    const s=String(label);
    parts.push('<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+size+'">'+xmlText(s.length>max?s.slice(0,max-1)+"…":s)+'</text>');
  };
  const rect=(x:number,y:number,w:number,h:number,color:string)=>
    parts.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+color+'"/>');
  text(320,31,chart.title,"middle",21,50);
  const series=header.length-1, pie=chart.kind==="pie", bar=chart.kind==="bar";
  const keys=pie ? rows.map(r=>r[0]) : header.slice(1);
  if (chart.legend) {
    const n=Math.min(6,keys.length);
    keys.slice(0,n).forEach((key,i)=>{
      const x=20+i*600/n;
      rect(x,351,12,12,colors[i]); text(x+17,362,key,"start",13,Math.floor(65/n));
    });
  }
  const top=62,bottom=chart.legend?303:335;
  if (pie) {
    const total=rows.reduce((sum,row)=>sum+Math.abs(+row[1]),0);
    let offset=0;
    rows.forEach((row,i)=>{
      const p=total?Math.abs(+row[1])/total:0;
      if (!p) return;
      parts.push('<circle cx="320" cy="190" r="65" fill="none" stroke="'+colors[i%6]+'" stroke-width="130" pathLength="1" stroke-dasharray="'+p+' 1" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 320 190)"/>');
      const a=(offset+p/2)*2*Math.PI;
      if (chart.labels && p>.045) parts.push('<text fill="white" text-anchor="middle" x="'+(320+90*Math.sin(a))+'" y="'+(195-90*Math.cos(a))+'">'+Math.round(p*100)+'%</text>');
      offset+=p;
    });
    if (!total) text(320,190,"0");
  } else {
    const nums=rows.flatMap(r=>r.slice(1).map(Number));
    const low=Math.min(0,...nums),high=Math.max(0,...nums) || (low?0:1);
    const left=bar?105:74,right=bar?583:612;
    const scale=(v:number)=>bar ? left+(right-left)*(v-low)/(high-low) : bottom-(bottom-top)*(v-low)/(high-low);
    for (let i=0;i<=4;i++) {
      const v=low+(high-low)*i/4, pos=scale(v);
      rect(bar?pos:left,bar?top:pos,bar?1:right-left,bar?bottom-top:1,"#dce4ee");
      text(bar?pos:left-8,bar?bottom+22:pos+5,+v.toPrecision(4),bar?"middle":"end",13);
    }
    const step=(bar?bottom-top:right-left)/rows.length;
    const center=(i:number)=>(bar?top:left)+step*(i+.5);
    const zero=scale(0);
    rows.forEach((row,i)=>{
      if (i%Math.ceil(rows.length/(bar?10:8))===0) text(bar?left-8:center(i),bar?center(i)+4:bottom+22,row[0],bar?"end":"middle",13,bar?12:9);
    });
    for (let j=0;j<series;j++) {
      const color=colors[j];
      if (chart.kind==="line" || chart.kind==="area") {
        const points=rows.map((r,i)=>center(i)+","+scale(+r[j+1])).join(" ");
        if (chart.kind==="area") parts.push('<polygon points="'+center(0)+','+zero+' '+points+' '+center(rows.length-1)+','+zero+'" fill="'+color+'" opacity=".2"/>');
        parts.push('<polyline fill="none" stroke="'+color+'" stroke-width="3" points="'+points+'"/>');
      }
      rows.forEach((row,i)=>{
        const v=+row[j+1],pos=scale(v),width=step*.7/series;
        const mid=center(i)+width*(j-(series-1)/2);
        if (bar) rect(Math.min(pos,zero),mid-width*.45,Math.abs(pos-zero),width*.9,color);
        else if (chart.kind==="column") rect(mid-width*.45,Math.min(pos,zero),width*.9,Math.abs(pos-zero),color);
        else parts.push('<circle cx="'+center(i)+'" cy="'+pos+'" r="4" fill="'+color+'"/>');
        if (chart.labels && rows.length*series<=30 && row[j+1]!=="") text(bar?pos+6:chart.kind==="column"?mid:center(i),bar?mid+4:pos-8,v,bar?"start":"middle",12);
      });
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="384" viewBox="0 0 640 384" font-family="Arial,sans-serif" fill="#24354a"><rect width="640" height="384" rx="6" fill="white"/>'+parts.join("")+'</svg>';
}
