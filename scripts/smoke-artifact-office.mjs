// Run with node scripts/smoke-artifact-office.mjs. Set PW_BROWSER to a Chromium executable outside Windows.
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";

const dir = await mkdtemp(path.join(tmpdir(),"pagewise-editors-"));
console.log("Editor screenshots",dir);
const globals = path.resolve("src/app/globals.css");
const source = (await readFile(globals,"utf8")).replace('@import "katex/dist/katex.min.css";',"")
  .replace('@import "tailwindcss";','@import "tailwindcss" source(none);\n@source "../features/artifacts";');
const {css} = await postcss([tailwind()]).process(source,{from:globals});
const result = await build({
  stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
    import {useState} from "react";
    import {createRoot} from "react-dom/client";
    import {ArtifactPreviewBody,buildArtifactSeed,ArtifactStudioShell,buildArtifactRefinePrompt,detectStudioArtifactsInMarkdown} from "@/features/artifacts";
    const seed = buildArtifactSeed(location.pathname==="/studio"?"chart":location.pathname.slice(1),"en");
    const artifact = {...seed,id:"preview",source:"user",version:1,totalVersions:1,artifactKey:"preview"};
    const examples = ["chart","svg","chart"].map((kind,i)=>({...artifact,...buildArtifactSeed(kind,"en","A & B < C "+i),id:String(i),artifactKey:kind+i}));
    function Studio(){
      const [id,select]=useState("0");
      const [files,update]=useState(examples);
      return <ArtifactStudioShell artifacts={files} locale="en" activeArtifactId={id}
        onCreate={async seed=>{
          const key=String(files.length);
          update([...files,{...artifact,...seed,id:key,artifactKey:key}]);
          select(key);
        }}
        onClose={()=>{}} onSelectArtifact={select}
        onRefineArtifact={(artifact,instruction,latestCode)=>{
          const prompt=buildArtifactRefinePrompt({artifact,instruction,latestCode,locale:"en"});
          const [next]=detectStudioArtifactsInMarkdown(prompt);
          window.roundTrip=next?.code===latestCode && next?.artifactKey===artifact.artifactKey;
        }}/>;
    }
    function Fixture(){
      const [code,setCode]=useState(seed.code);
      window.sampleCode=code;
      return <ArtifactPreviewBody artifact={artifact} code={code} locale="en" strictCsp onChangeCode={setCode}/>;
    }
    createRoot(document.getElementById("root")).render(location.pathname==="/studio"?<Studio/>:<Fixture/>);
  `},bundle:true,write:false,jsx:"automatic",outdir:"out",
  // Next normally substitutes its environment flags during compilation.
  define:{"process.env.NODE_ENV":'"production"', "process.env":'{"NODE_ENV":"production"}'},
  loader:{".woff2":"empty",".ttf":"empty",".woff":"empty"},
});
const asset = ext=>result.outputFiles.find(f=>f.path.endsWith(ext))?.text ?? "";
const executablePath =
  process.env.PW_BROWSER || process.env.CHROMIUM_EXECUTABLE_PATH || undefined;
const browser = await chromium.launch(
  executablePath
    ? { executablePath }
    : process.platform === "win32"
      ? { channel: process.env.PW_BROWSER_CHANNEL || "msedge" }
      : {}
);
try {
  const page=await browser.newPage({viewport:{width:850,height:760}});
  const errors=[];
  page.setDefaultTimeout(6500);
  page.on("pageerror",err=>{ console.error(err.message); errors.push(err.message); });
  const js=asset(".js");
  await page.route("**/*",route=>{
    const url = new URL(route.request().url());
    if (url.origin!=="http://studio.test") return route.abort();
    if(url.pathname==="/app.js") return route.fulfill({contentType:"application/javascript",body:js});
    return route.fulfill({contentType:"text/html",body:'<!doctype html><meta charset="UTF-8"><style>'+css+asset(".css")+
      '</style><div style="height:100dvh" id="root"></div><script src="/app.js"></script>'});
  });
  const click=title=>page.getByTitle(title,{exact:true}).first().click();
  const ribbon=name=>page.getByRole("tab",{name,exact:true}).click();
  const open=kind=>page.goto("http://studio.test/"+kind);
  const snap=kind=>page.screenshot({path:path.join(dir,kind+".png")});
  const code=()=>page.evaluate(()=>window.sampleCode);
  const data=async()=>JSON.parse(await code());
  const drag=async(locator,dx,dy)=>{
    const box=await locator.boundingBox();
    assert(box);
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:8});
    await page.mouse.up();
  };

  await open("studio");
  await page.getByRole("tab",{name:"Chart"}).waitFor();
  assert.equal(await page.getByRole("tab").count(),2);
  await click("Donut");
  await snap("donut");
  const [chartImage]=await Promise.all([page.waitForEvent("download"),click("PNG")]);
  assert.equal(await chartImage.failure(),null);
  await click("Stacked");
  await page.locator("summary").click();
  await click("Add series");
  await page.getByLabel("Series 2 1",{exact:true}).fill("-34");
  await click("Properties");
  await page.getByLabel("Target",{exact:true}).fill("52");
  await snap("stacked");
  await click("Create an artifact");
  await page.getByPlaceholder("Optional title").fill("Second design");
  await page.getByRole("button",{name:"Design SVG"}).click();
  await page.locator("svg[data-scene]").waitFor();
  assert.equal(await page.getByRole("tab").count(),2);
  await page.getByLabel("All artifacts and versions").selectOption("1");
  await page.getByRole("button",{name:"Design",exact:true}).click();
  assert(await page.evaluate(()=>window.roundTrip),"Design survives AI round-trip with XML entities");
  await click("Replace design colors");
  await page.getByLabel("Color theme").selectOption("studioSea");
  await click("Select all objects");
  await page.getByLabel("Arrange",{exact:true}).waitFor();
  await snap("design-multi");
  await page.getByRole("tab",{name:"Chart"}).click();
  assert.equal(await page.getByTitle("Stacked",{exact:true}).getAttribute("aria-pressed"),"true");
  await page.setViewportSize({width:410,height:690});
  await snap("studio-narrow");
  assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  assert(await page.locator("svg[role=img]").evaluate(el=>el.clientWidth<=el.parentElement.clientWidth));
  await page.locator("summary").click();
  await click("Paste table");
  await page.locator("textarea").fill("Month\tA\tB\nJan\t1\t-2\nFeb\t2\t3");
  await click("Replace chart data");
  assert.equal(await page.getByLabel("B 1",{exact:true}).inputValue(),"-2");
  await page.setViewportSize({width:850,height:760});
  console.log("Studio tabs, chart PNG, data, design AI round-trip and multi-selection passed");

  await open("docx");
  const word=page.locator(".tiptap");
  await word.click();
  await snap("word");
  await word.press("Control+a");
  await page.keyboard.insertText("PageWise");
  await word.press("Control+a");
  await click("Bold");
  await word.locator("strong").waitFor();
  await word.press("End");
  await ribbon("Insert");
  await click("Table");
  await page.getByRole("button",{name:"Table 3 × 3"}).click();
  await word.locator("table").waitFor();
  assert.match(await code(),/<article>.*PageWise.*<table/s);
  await word.locator("td").first().click();
  await click("Header row");
  await word.press("Control+End");
  await ribbon("Layout");
  await page.getByLabel("Orientation").selectOption("1");
  await page.getByLabel("Header",{exact:true}).fill("Annual review");
  await page.getByLabel("Page numbers").check();
  await word.locator("h1,p").first().click();
  await page.getByLabel("Line spacing").selectOption("2");
  await click("Increase indent");
  await click("Page break");
  await word.locator("[data-page-break]").waitFor();
  await page.locator('[data-page-sheet="2"]').waitFor();
  assert.equal(await page.locator("[data-page-sheet]").count(),2);
  assert.equal(await page.getByTitle("Double-click to edit footer").nth(1).locator("span").last().textContent(),"2");
  assert.match(decodeURIComponent(await code()),/Annual review/);
  assert.match(await code(),/line-height: 2/);
  assert.match(await code(),/margin-left: 18pt/);
  await snap("word-layout");
  await word.press("Control+f");
  await page.getByRole("searchbox").fill("pagewise");
  await page.getByPlaceholder("Replace with").fill("Studio");
  await click("Replace all");
  assert.match(await code(),/Studio/);
  console.log("DOCX formatting, tables, page and paragraph setup passed");

  await open("xlsx");
  await page.locator('[data-address="B2"]').click();
  await page.locator('[data-cell="B2"]').fill("=$A$1+A2");
  await page.locator('[data-address="B4"]').click({modifiers:["Shift"]});
  await click("Bold");
  await ribbon("View");
  await click("Freeze Top Row");
  await ribbon("Home");
  await click("Fill down");
  const sheet=(await data()).sheets[0];
  assert.equal(sheet.rows[3][1],"=$A$1+A4");
  assert(sheet.styles.B4.bold && sheet.freeze);
  await page.locator('[data-address="C2"]').click();
  await page.locator('[data-cell="C2"]').fill('=IF(2>1,20,1/0)');
  await page.locator('[data-address="D2"]').click({modifiers:["Shift"]});
  await click("Fill right");
  await page.getByLabel("Cell borders").selectOption("all");
  assert.equal((await data()).sheets[0].styles.D2.borderStyle,"all");
  await click("Conditional formatting");
  await page.getByLabel("Threshold").fill("10");
  await click("Apply");
  assert.equal((await data()).sheets[0].styles.D2.rule.threshold,10);
  await page.locator('[data-address="E2"]').click();
  const value=page.locator('[data-address="D2"]');
  assert.equal(await value.textContent(),"20");
  assert.equal(await value.evaluate(el=>el.style.backgroundColor),"rgb(187, 247, 208)");
  await page.locator('[data-address="C2"]').click();
  await ribbon("Insert");
  await click("Insert column left");
  assert.equal((await data()).sheets[0].styles.E2.rule.threshold,10);
  await ribbon("Data");
  await click("Delete column");
  assert.equal((await data()).sheets[0].styles.D2.rule.threshold,10);
  await snap("sheet");
  console.log("XLSX selection, formatting and fill passed");

  await open("pptx");
  await click("Duplicate");
  await click("Notes");
  await page.getByRole("textbox",{name:"Notes"}).fill("Test notes");
  await click("Rectangle");
  const shape=page.locator("svg[data-scene] [data-item]").last();
  const before=(await data()).slides[1].scene.layers.at(-1);
  await drag(shape,35,25);
  const slide=(await data()).slides[1];
  assert.equal(slide.notes,"Test notes");
  assert(slide.scene.layers.at(-1).x>before.x);
  await shape.dblclick();
  await page.getByRole("textbox",{name:"Edit text"}).fill("New label");
  await click("Done");
  assert.equal((await data()).slides[1].scene.layers.at(-1).text,"New label");
  await click("Ellipse");
  await click("Select all objects");
  await page.getByLabel("Arrange",{exact:true}).selectOption("left");
  const items=(await data()).slides[1].scene.layers;
  assert(items.every(item=>item.x===items[0].x));
  await click("Copy objects");
  await ribbon("Transitions");
  await click("fade");
  await click("Apply to all slides");
  await ribbon("Home");
  await click("Hide slide");
  await page.locator("button[aria-current]").last().click();
  await click("Paste objects");
  assert((await data()).slides.at(-1).scene.layers.length>items.length);
  assert.equal((await data()).slides.at(-1).transition,"fade");
  await snap("slides");
  await click("Present from beginning");
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator("dialog span.font-mono").textContent(),"3 / 3");
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({state:"hidden"});
  await ribbon("Slide Show");
  await click("Present");
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({state:"hidden"});
  console.log("PPTX duplicate, notes, shape drag and presentation passed");

  const picture=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
  for (const kind of ["xlsx","docx","pptx"]) {
    await open(kind);
    if (kind==="xlsx") {
      await page.locator('[data-address="A1"]').click();
      await page.locator('[data-address="B4"]').click({modifiers:["Shift"]});
      await page.getByLabel("Decimal places").selectOption("3");
      await page.getByLabel("Vertical alignment").selectOption("top");
      assert.equal((await data()).sheets[0].styles.B4.vertical,"top");
    } else if (kind==="docx") {
      await word.click();
      await word.press("Control+End");
    }
    if (kind !== "pptx") await ribbon("Insert");
    await click("Insert chart");
    const panel=page.locator("dialog[open]");
    await panel.getByLabel("Chart type").selectOption("line");
    await panel.getByLabel("Chart title").fill("Q1 & Q2");
    await panel.getByLabel("Data labels").check();
    if (kind!=="xlsx") await panel.getByLabel("Chart data").fill("Name\tSales\tPlan\nJan\t22\t38\nFeb\t47\t32");
    await snap(kind+"-chart");
    const testImage=await panel.locator("svg").last().screenshot();
    await panel.getByText("Apply",{exact:true}).click();
    if (kind==="xlsx") {
      assert.equal((await data()).sheets[0].graphics[0].graphic.range,"A1:B4");
      const chart=page.locator("[data-sheet-object]").first();
      const before=await chart.getAttribute("style");
      await page.locator('[data-address="B2"]').click();
      await page.locator('[data-cell="B2"]').fill("400");
      assert.notEqual(await chart.getAttribute("style"),before);
    }
    if (kind==="docx") await word.locator("figure").first().click();
    await click("Edit graphic");
    await panel.getByLabel("Chart type").selectOption("area");
    await panel.getByText("Apply",{exact:true}).click();
    if (kind==="xlsx") {
      await page.locator('[data-address="A1"]').click();
      await page.locator('[data-address="B3"]').click({modifiers:["Shift"]});
      await click("Use selected range");
      assert.equal((await data()).sheets[0].graphics[0].graphic.range,"A1:B3");
      await page.locator('[data-address="F1"]').click();
    }
    await page.locator('input[type="file"][aria-label="Insert picture"]').first().setInputFiles({name:"Sample.png",mimeType:"image/png",buffer:picture});
    await panel.getByLabel("Alt text").fill("Logo 2026");
    await panel.locator('input[type="file"]').setInputFiles({name:"Larger.png",mimeType:"image/png",buffer:testImage});
    await panel.getByText("Apply",{exact:true}).waitFor();
    await panel.getByLabel("Width",{exact:true}).fill("160");
    await panel.getByLabel("Width",{exact:true}).press("Tab");
    await click("Crop picture");
    await panel.getByLabel("Left crop",{exact:true}).press("ArrowRight");
    await panel.getByLabel("Left crop",{exact:true}).press("ArrowRight");
    await panel.getByText("Apply",{exact:true}).click();
    await panel.waitFor({state:"hidden"});
    const saved=await code();
    if(kind==="xlsx"){
      assert.equal((await data()).sheets[0].graphics[1].w,157);
      await drag(page.locator('[data-sheet-object="1"]'),5,64);
      assert((await data()).sheets[0].graphics[1].y>0);
    } else if(kind==="pptx"){
      assert.equal((await data()).slides[0].scene.layers.at(-1).w,157);
    } else assert.equal(await word.locator("figure img").last().getAttribute("width"),"157");
    assert(saved.includes("Logo 2026") && saved.includes("data:image/png;base64,"),kind+" retains picture");
    assert(saved.includes("area") && saved.includes("Q1"),kind+" retains edited chart");
    if (kind==="docx") assert.equal(await word.locator("figure").count(),2);
    if (kind==="pptx") {
      assert.equal(await page.locator("[data-scene] image").count(),2);
      const layers=(await data()).slides[0].scene.layers;
      for (const [i,layer] of layers.entries()) {
        if (!layer.graphic) continue;
        assert(layers.slice(0,i).every(l=>layer.x>=l.x+l.w || layer.y>=l.y+l.h ||
          layer.x+layer.w<=l.x || layer.y+layer.h<=l.y),"Inserted graphics avoid existing objects");
      }
    }
    await snap(kind+"-embedded");
    console.log(kind+" graphics and editing passed");
  }

  await open("whiteboard");
  await click("Add card");
  await page.getByRole("textbox",{name:"Edit text"}).fill("Hello");
  await click("Done");
  await click("Freehand");
  await page.mouse.move(50,350);
  await page.mouse.down();
  await page.mouse.move(180,420,{steps:16});
  await page.mouse.up();
  assert.equal((await data()).cards.at(-1).text,"Hello");
  assert.equal((await data()).layers.at(-1).type,"ink");
  await snap("board");
  console.log("Whiteboard notes and freehand passed");

  await open("svg");
  page.on("dialog",dialog=>dialog.accept());
  await page.getByLabel("Templates").selectOption("banner");
  await click("Ellipse");
  await page.getByLabel("Canvas size").selectOption("1080×1080");
  assert.match(await code(),/viewBox="0 0 1080 1080"/);
  assert.match(await code(),/<ellipse/);
  await click("Replace design colors");
  await page.getByLabel("#123938").fill("#172746");
  assert.match(await code(),/#172746/);
  await click("Replace design colors");
  const [download]=await Promise.all([page.waitForEvent("download"),click("PNG")]);
  assert.equal(await download.failure(),null);
  await snap("design");
  await page.setViewportSize({width:410,height:690});
  await snap("narrow");
  assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  for(const kind of ["docx","pptx","xlsx"]){
    await open(kind);
    const selector=kind==="docx" ? ".tiptap" : kind==="pptx" ? "[data-scene]" : "[data-address]";
    await page.locator(selector).first().waitFor();
    if(kind==="docx") await ribbon("Layout");
    if(kind==="xlsx") await click("Conditional formatting");
    if(kind==="pptx") await click("Select all objects");
    const box=await page.locator(selector).first().boundingBox();
    assert(box && box.height>10 && box.y<690,kind+" editing surface is visible");
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await snap(kind+"-narrow");
  }
  assert.deepEqual(errors,[]);
  console.log("Design template, layer, canvas resize and narrow layout passed");
} finally {
  await browser.close();
}
