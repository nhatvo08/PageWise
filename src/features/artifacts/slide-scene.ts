import { makeLayer, type Scene, type Layer } from "./scene";
import type { SlideItemData, SlideLayoutId, SlideThemeId } from "./structured-types";

const themes = {
  corporate: ["#0f172a","#f8fafc","#38bdf8","#a8bbd3"],
  academic: ["#faf8f5","#1c1917","#991b1b","#57534e"],
  light: ["#ffffff","#111827","#2563eb","#566277"],
  dark: ["#18181b","#f4f4f5","#a78bfa","#bfbfcd"],
};

export function sceneForSlide(slide: SlideItemData, theme: SlideThemeId): Scene {
  if (slide.scene) return slide.scene;
  const [background,color,accent,sub] = themes[theme];
  const centered = slide.layout === "title";
  const columns = slide.layout === "two_column";
  const align = centered ? "center" : "left";
  const y = centered ? (slide.body || slide.bullets?.length ? 110 : 200) : 60;
  const size = slide.title.length > 75 ? 32 : slide.title.length > 36 ? 40 : 48;
  const lines = slide.title.length * size > 1500 ? 2 : 1;
  const baseline = y + lines*size*1.24 + 12;
  const top = baseline + (slide.subtitle ? 64 : 18);
  const layers: Layer[] = [
    makeLayer("rect",centered ? 444:60,y-24,{role:"accent",w:72,h:6,fill:accent,radius:3}),
    makeLayer("text",60,y,{role:"title",w:840,h:baseline-y-8,color,text:slide.title,bold:true,size,align}),
  ];
  if (slide.subtitle) layers.push(makeLayer("text",60,baseline,
    {role:"subtitle",w:840,h:54,color:sub,text:slide.subtitle,size:26,align}));
  const bullets = slide.bullets ?? [];
  const split = columns && !slide.body && bullets.length > 1;
  const narrow = columns && (split || (!!slide.body && !!bullets.length));
  const w = narrow ? 398 : 840;
  const bodyHeight = !columns && bullets.length ? Math.min(136,Math.max(50,Math.ceil((slide.body?.length ?? 0)/60)*32)) : 500-top;
  if (slide.body) layers.push(makeLayer("text",60,top,
    {role:"body",w,h:bodyHeight,color,text:slide.body,size:24,align}));
  const start = top + (!columns && slide.body ? bodyHeight+12 : 0);
  const half = Math.ceil(bullets.length/2);
  const groups = split ? [bullets.slice(0,half),bullets.slice(half)] : [bullets];
  groups.forEach((group,i) => {
    if (!group.length) return;
    layers.push(makeLayer("text",narrow && (i || slide.body) ? 502 : 60,start,{
      role:"bullets",w,h:Math.max(32,508-start),color,align,
      text:group.map(line=>"•  "+line).join("\n"),
      size:Math.max(15,Math.min(26,Math.floor((508-start)/(1.35*group.length)))),
    }));
  });
  return {width:960,height:540,background,layers};
}

export function slideFromScene(slide: SlideItemData, scene: Scene): SlideItemData {
  const text = (role: Layer["role"]) => scene.layers.find(l=>l.role===role)?.text;
  return { ...slide,scene,title:text("title") ?? "",subtitle:text("subtitle"),body:text("body"),
    bullets:scene.layers.filter(l=>l.role==="bullets").flatMap(l=>
      l.text.split("\n").map(line=>line.replace(/^•\s*/,""))) };
}

export function relayoutSlide(slide: SlideItemData, layout: SlideLayoutId, theme: SlideThemeId) {
  const next = {...slide,layout};
  if (!slide.scene) return next;
  const template = sceneForSlide({...next,scene:undefined},theme);
  const layers = template.layers.flatMap(l => {
    const prev = slide.scene?.layers.find(p=>p.role===l.role);
    return prev ? [{...prev,x:l.x,y:l.y,w:l.w,h:l.h,align:l.align,text:l.text}] : [];
  });
  return {...next,scene:{...slide.scene,layers:[...layers,...slide.scene.layers.filter(l=>!l.role)]}};
}

export function applySlideTheme(slide: SlideItemData, theme: SlideThemeId) {
  if (!slide.scene) return slide;
  const [background,color,accent,sub] = themes[theme];
  return {...slide,scene:{...slide.scene,background,layers:slide.scene.layers.map(l =>
    !l.role ? l : l.role==="accent" ? {...l,fill:accent} : {...l,color:l.role==="subtitle"?sub:color})}};
}
