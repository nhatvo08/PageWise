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
    import {ArtifactPreviewBody,buildArtifactSeed} from "@/features/artifacts";
    const seed = buildArtifactSeed(location.pathname.slice(1),"en");
    const artifact = {...seed,id:"preview",source:"user",version:1,totalVersions:1,artifactKey:"preview"};
    function Fixture(){
      const [code,setCode]=useState(seed.code);
      window.sampleCode=code;
      return <ArtifactPreviewBody artifact={artifact} code={code} locale="en" strictCsp onChangeCode={setCode}/>;
    }
    createRoot(document.getElementById("root")).render(<Fixture/>);
  `},bundle:true,write:false,jsx:"automatic",outdir:"out",
  // The shared utils module also imports node:crypto for unrelated server utilities.
  plugins:[{name:"browser-crypto",setup(b){
    b.onResolve({filter:/^crypto$/},()=>({path:"crypto",namespace:"web"}));
    b.onLoad({filter:/.*/,namespace:"web"},()=>({contents:"export default globalThis.crypto"}));
  }}],
  define:{"process.env.NODE_ENV":'"production"'},loader:{".woff2":"empty",".ttf":"empty",".woff":"empty"},
});
const asset = ext=>result.outputFiles.find(f=>f.path.endsWith(ext))?.text ?? "";
const browser = await chromium.launch(process.env.PW_BROWSER
  ? {executablePath:process.env.PW_BROWSER} : {channel:"msedge"});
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
  await click("Table");
  await word.locator("table").waitFor();
  assert.match(await code(),/<article>.*PageWise.*<table/s);
  console.log("DOCX formatting and table passed");

  await open("xlsx");
  await page.locator('[data-address="B2"]').click();
  await page.locator('[data-cell="B2"]').fill("=$A$1+A2");
  await page.locator('[data-address="B4"]').click({modifiers:["Shift"]});
  await click("Bold");
  await click("Freeze top row");
  await click("Fill down");
  const sheet=(await data()).sheets[0];
  assert.equal(sheet.rows[3][1],"=$A$1+A4");
  assert(sheet.styles.B4.bold && sheet.freeze);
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
  await snap("slides");
  await click("Present");
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({state:"hidden"});
  console.log("PPTX duplicate, notes, shape drag and presentation passed");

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
  assert.deepEqual(errors,[]);
  console.log("Design template, layer, canvas resize and narrow layout passed");
} finally {
  await browser.close();
}
