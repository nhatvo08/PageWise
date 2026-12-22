import type { Ref } from "react";
import { chartColors, chartScale, chartSeries, type Chart } from "../chart";
import { translations, type Locale } from "@/lib/i18n/translations";

const clip = (s:string,n:number) => s.length>n ? s.slice(0,n-1)+"…" : s;
type Plot = {
  chart:Chart;
  series:ReturnType<typeof chartSeries>;
  width:number;
  height:number;
  fmt:(v:number)=>string;
  exact:(v:number)=>string;
};

export function ChartPlot({chart,locale,title,svg}:{chart:Chart;locale:Locale;title:string;svg:Ref<SVGSVGElement>}) {
  const t = translations[locale];
  const series = chartSeries(chart,t.studioValue);
  const {type,labels,unit,source,subtitle} = chart;
  const n = labels.length;
  const m = series.length;
  const pie = type==="pie" || type==="donut";
  const radial = pie || type==="radar";
  const horizontal = type==="horizontal";
  const heat = type==="heatmap";
  const fmt = new Intl.NumberFormat(locale,{notation:"compact",maximumSignificantDigits:4}).format;
  const exact = new Intl.NumberFormat(locale,{maximumSignificantDigits:15}).format;
  const width = radial || horizontal ? 640 : Math.max(640,Math.min(3800,110+n*(type==="bar"?Math.max(64,m*27):70)));
  const height = horizontal ? Math.max(320,Math.min(3550,n*Math.max(44,m*23)+48)) :
    heat ? 62+Math.max(110,m*48) : radial ? 382 : 328;
  const legend = chart.legend ?? (m>1 || !!chart.name || pie);
  const top = 56+(subtitle?24:0)+(legend && !pie ? 26*Math.ceil(m/3):0);
  const total = top+height+(source?38:14);
  const props = {chart,series,width,height,fmt,exact};
  return <svg ref={svg} role="img" aria-label={title} width={width} height={total} viewBox={"0 0 "+width+" "+total}
    className="mx-auto block h-auto w-full" style={{minWidth:width>640?width*.7:undefined,
      maxWidth:width>640?width:`clamp(480px, ${width/total*78}cqh, 920px)`}}
    fontFamily="Arial, sans-serif" fontSize="13" fill="#25334a">
    <title>{title}</title>
    <rect width={width} height={total} fill="#ffffff" rx={14}/>
    <text x="24" y="34" fontWeight="700" fontSize="20">{clip(title,unit?34:46)}</text>
    {unit && <text x={width-24} y="33" fill="#526079" textAnchor="end">{clip(unit,18)}</text>}
    {subtitle && <text x="24" y="57" fill="#526079" fontSize="14">{clip(subtitle,78)}</text>}
    {legend && !pie && series.map((s,j)=><g key={j} transform={"translate("+(24+(j%3)*200)+" "+(52+(subtitle?24:0)+26*Math.floor(j/3))+")"}>
      <rect width="11" height="11" rx="3" fill={s.color}/>
      <text x="18" y="11">{clip(s.name,23)}</text>
    </g>)}
    <g transform={"translate(0 "+top+")"}>
      {pie ? <Slices {...props} legend={legend}/> : type==="radar" ? <Radar {...props}/> :
        heat ? <Heatmap {...props}/> : <Axes {...props} targetLabel={t.studioTarget}/>}
    </g>
    {source && <text x="24" y={total-18} fill="#596780">{clip(source,86)}</text>}
  </svg>;
}

function Axes({chart,series,width,height,fmt,exact,targetLabel}:Plot & {targetLabel:string}) {
  const {labels,type,target,grid=true} = chart;
  const horizontal = type==="horizontal";
  const stacked = type==="stacked";
  const line = type==="line" || type==="area";
  const {bands,ticks,ratio} = chartScale(chart);
  const left = horizontal ? 136 : 76;
  const right = width-(horizontal?72:32);
  const top = 30, bottom = height-40;
  const step = (horizontal ? bottom-top : right-left)/labels.length;
  const center = (i:number)=>(horizontal?top:left)+step*(i+.5);
  const pos = (v:number)=>horizontal ? left+ratio(v)*(right-left) : bottom-ratio(v)*(bottom-top);
  const size = Math.min(58,step*.76/(stacked?1:series.length));
  const show = chart.showValues ?? (series.length===1 && labels.length<16);
  const stride = Math.ceil((horizontal?18:68)/step);
  const rule = (v:number)=> horizontal ? "M"+pos(v)+" "+top+"V"+bottom : "M"+left+" "+pos(v)+"H"+right;
  return <>
    {ticks.map(v=><g key={v}>
      {(grid || v===0) && <path stroke={v===0?"#a3afc0":"#e6ebf1"} d={rule(v)}/>}
      <text fill="#5a6980" textAnchor={horizontal?"middle":"end"} x={horizontal?pos(v):left-10} y={horizontal?bottom+24:pos(v)+4}>{fmt(v)}</text>
    </g>)}
    {labels.map((label,i)=>i%stride===0 && <text key={i} x={horizontal?left-12:center(i)}
      y={horizontal?center(i)+4:bottom+26} textAnchor={horizontal?"end":"middle"} fill="#526079">
      {clip(label,horizontal?16:Math.floor(step*stride/8))}<title>{label}</title>
    </text>)}
    {series.map((s,j)=>{
      const points = s.values.map((v,i)=>center(i)+","+pos(v)).join(" ");
      return <g key={j} fill={s.color}>
        {type==="area" && <polygon opacity=".14" points={center(0)+","+pos(0)+" "+points+" "+center(labels.length-1)+","+pos(0)}/>}
        {line && <polyline points={points} fill="none" stroke={s.color} strokeWidth="3" strokeLinejoin="round"/>}
        {s.values.map((v,i)=>{
          const {start,end} = bands[j][i];
          const offset = center(i)+(stacked || line ? 0 : (j-(series.length-1)/2)*size);
          const startPx = Math.min(pos(start),pos(end));
          const span = Math.abs(pos(start)-pos(end));
          const length = size*.9;
          return <g key={i}>
            <title>{labels[i]+" · "+s.name+" · "+exact(v)+" "+(chart.unit ?? "")}</title>
            {line ? <circle cx={offset} cy={pos(v)} r="4.5" stroke="white" strokeWidth="1.5"/> :
              <rect x={horizontal?startPx:offset-length/2} y={horizontal?offset-length/2:startPx}
                width={horizontal?span:length} height={horizontal?length:span} rx={stacked?0:Math.min(5,size/4)}/>}
            {show && (!stacked || span>=18) && <text fill="#1e293b" stroke="#fff" strokeWidth="3" paintOrder="stroke"
              fontWeight="600" fontSize="12" textAnchor={horizontal?(v<0?"end":"start"):"middle"}
              x={horizontal?pos(v)+(v<0?-6:6):offset}
              y={horizontal?offset+4:stacked?startPx+span/2+4:pos(v)+(v<0?16:-10)}>{fmt(v)}</text>}
          </g>;
        })}
      </g>;
    })}
    {target!==undefined && <g>
      <path d={rule(target)} stroke="#b44129" strokeWidth="1.8" strokeDasharray="6 4"/>
      <text x={horizontal?pos(target):right} y={horizontal?17:pos(target)-6} textAnchor={horizontal?"middle":"end"}
        fill="#a03623" fontWeight="bold" stroke="white" paintOrder="stroke" strokeWidth="3">{targetLabel+" "+fmt(target)}</text>
    </g>}
  </>;
}

function Slices({chart,series,legend,fmt,exact}:Plot & {legend:boolean}) {
  const sum = chart.values.reduce((a,b)=>a+b,0);
  const cx = legend?190:320, cy=186, radius=chart.type==="pie"?76:114;
  const circumference = 2*Math.PI*radius;
  let offset = 0;
  return <>
    {chart.values.map((v,i)=>{
      const fraction = v/sum;
      const angle = (offset+fraction/2)*2*Math.PI;
      const start = offset;
      offset+=fraction;
      const color = i===0 ? series[0].color : chartColors[i] ?? ["#e879ae","#139ab5","#64748b","#ad6744"][i-8];
      const pct = fmt(fraction*100)+"%";
      return <g key={i}>
        <title>{chart.labels[i]+" · "+exact(v)+" · "+pct}</title>
        {v>0 && <circle cx={cx} cy={cy} r={radius} fill="none" stroke={color} strokeWidth={chart.type==="pie"?152:76}
          transform={"rotate(-90 "+cx+" "+cy+")"} strokeDasharray={fraction*circumference+" "+circumference}
          strokeDashoffset={-start*circumference}/>}
        {chart.showValues!==false && fraction>.065 && <text x={cx+Math.sin(angle)*110} y={cy-Math.cos(angle)*110+4}
          textAnchor="middle" fill="white" stroke="#202941" strokeWidth="2" paintOrder="stroke" fontWeight="bold">{pct}</text>}
        {legend && <g transform={"translate(374 "+(cy+(i-chart.labels.length/2)*28)+")"}>
          <rect width="11" height="11" rx="3" fill={color}/>
          <text x="18" y="10">{clip(chart.labels[i],17)}</text>
          <text x="242" y="10" textAnchor="end">{fmt(v)+" · "+pct}</text>
        </g>}
      </g>;
    })}
    {chart.type==="donut" && <text x={cx} y={cy+7} textAnchor="middle" fontSize="22" fontWeight="bold">{fmt(sum)}</text>}
  </>;
}

function Radar({chart,series,exact,fmt}:Plot) {
  const max = Math.max(...series.flatMap(s=>s.values)) || 1;
  const point = (i:number,r:number) => {
    const a = i*2*Math.PI/chart.labels.length;
    return [320+Math.sin(a)*r,186-Math.cos(a)*r];
  };
  const outline = (values:number[])=>values.map((v,i)=>point(i,140*v/max).join(",")).join(" ");
  return <>
    {(chart.grid===false?[1]:[.25,.5,.75,1]).map(r=><polygon key={r} points={outline(chart.labels.map(()=>max*r))} fill="none" stroke="#cbd5e1"/>)}
    {chart.labels.map((label,i)=>{
      const [x,y]=point(i,165);
      return <g key={i}>
        <path stroke="#cbd5e1" d={"M320 186L"+point(i,140).join(" ")}/>
        <text x={x} y={y+4} textAnchor="middle">{clip(label,12)}</text>
      </g>;
    })}
    {series.map((s,j)=><g key={j} fill={s.color}>
      <polygon points={outline(s.values)} stroke={s.color} strokeWidth="2" fillOpacity=".12"/>
      {s.values.map((v,i)=>{
        const [x,y]=point(i,140*v/max);
        return <g key={i}>
          <title>{chart.labels[i]+" · "+s.name+" · "+exact(v)}</title>
          <circle cx={x} cy={y} r="4"/>
          {chart.showValues && <text x={x+6} y={y-5}>{fmt(v)}</text>}
        </g>;
      })}
    </g>)}
    <text x="24" y="370">0 – {fmt(max)}</text>
  </>;
}

function Heatmap({chart,series,width,height,fmt,exact}:Plot) {
  const values = series.flatMap(s=>s.values);
  const max = Math.max(...values.map(Math.abs)) || 1;
  const w=(width-144)/chart.labels.length, h=(height-58)/series.length;
  return <>
    {chart.labels.map((label,i)=><text key={i} x={120+w*(i+.5)} y="22" textAnchor="middle">{clip(label,Math.floor(w/8))}</text>)}
    {series.map((s,j)=><g key={j} transform={"translate(0 "+(34+j*h)+")"}>
      <text x="110" y={h/2+4} textAnchor="end">{clip(s.name,13)}</text>
      {s.values.map((v,i)=><g key={i} transform={"translate("+(120+w*i)+" 0)"}>
        <title>{chart.labels[i]+" · "+s.name+" · "+exact(v)}</title>
        <rect width={w-3} height={h-3} rx="5" fill={v<0?"#c43d32":s.color} opacity={.08+.92*Math.abs(v)/max}/>
        {chart.showValues!==false && <text x={w/2} y={h/2+3} fontSize="12" textAnchor="middle" stroke="white" paintOrder="stroke" strokeWidth="2">{fmt(v)}</text>}
      </g>)}
    </g>)}
  </>;
}
