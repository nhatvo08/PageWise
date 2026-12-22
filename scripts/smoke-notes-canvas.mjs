// Run after npm run build. Uses a disposable account, server and SQLite data root.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const socket = createServer();
await new Promise(resolve => socket.listen(0, host, resolve));
const { port } = socket.address();
await new Promise(resolve => socket.close(resolve));
const baseURL = "http://" + host + ":" + port;
const dir = mkdtempSync(join(tmpdir(), "pw-notes-e2e-"));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)], {
  env: {
    ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
    PAGEWISE_DATA_DIR: dir, PAGEWISE_DATABASE_URL: "", PAGEWISE_PUBLIC: "",
    PAGEWISE_REGISTRATION: "open", PAGEWISE_EMAIL_FROM: "", SMTP_HOST: "", RESEND_API_KEY: "",
  },
  stdio: "inherit", windowsHide: true,
});
let browser, page;
try {
  for (let i = 0; i < 100; i++) {
    assert.equal(server.exitCode, null);
    if (await fetch(baseURL + "/login").then(r => r.ok).catch(() => false)) break;
    await sleep(200);
  }
  browser = await chromium.launch({ channel: process.env.PW_BROWSER_CHANNEL || "msedge", headless: true });
  page = await browser.newPage({ baseURL, viewport: { width: 1920, height: 1080 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const post = async (url, data) => {
    const result = await page.request.post(url, { data, headers: { Origin: baseURL } });
    assert.ok(result.ok(), url + " HTTP " + result.status() + " " + (await result.text()).slice(0,180));
    return result.json();
  };
  await post("/api/auth", { action:"register", email:"e2e@example.test", password:randomUUID() });
  const { note: target } = await post("/api/notes", { title:"Alpha", content:"# Alpha\n- [ ] Learn graphs\n#lab\n\nBlock sample ^idea-2\n\nSeparate paragraph" });
  const { note: source } = await post("/api/notes", { title:"Beta", content:"[[Alpha|A]]\n- [x] Done\n#lab\n\n![[Alpha#^idea-2]]" });
  const vault = async () => (await page.request.get("/api/notes?includeVaultMeta=true")).json();
  const waitSave = (path) => page.waitForResponse(r =>
    r.request().method() === "PATCH" && r.url().endsWith(path) && r.ok());
  await page.goto("/notes?noteId=" + target.id);
  const title = page.locator('input[placeholder^="Tiêu đề ghi chú"],input[placeholder^="Note title"]');
  await title.waitFor();
  const saved = waitSave("/api/notes/" + target.id);
  await title.fill("Gamma");
  await saved;
  assert.ok((await vault()).notes.find(n => n.id === source.id).content.includes("[[Gamma|A]]"));
  console.log("PASS idle rename refactors backlinks");
  await page.locator('button[title="Tìm kiếm toàn văn"],button[title="Full-Text Search"]').first().click();
  const search = page.locator('input[type="search"]').last();
  await search.fill("task:done");
  await page.getByText(/Done · L2/).click();
  await page.waitForFunction(() => document.activeElement?.classList.contains("cm-content"));
  assert.equal(await title.inputValue(), "Beta");
  console.log("PASS task search and editor navigation");
  await page.locator('button[title="Đọc"],button[title="Read"]').first().click();
  const embed = page.locator(".reader-prose").filter({hasText:"Block sample"}).first();
  await embed.waitFor();
  assert.ok(!(await embed.innerText()).includes("Separate paragraph"));
  console.log("PASS reading mode embeds just the requested block");
  await search.fill("tag:lab");
  const created = page.waitForResponse(r => r.request().method() === "POST" && r.url().endsWith("/api/notes/canvases"));
  await page.getByRole("button", {name: /(?:Tạo Canvas|Create Canvas) \(2\)/}).click();
  const { canvas } = await (await created).json();
  assert.equal(canvas.data.nodes.length, 2);
  assert.equal(canvas.data.edges.length, 1);
  const canvasTitle = page.getByLabel("Canvas title", {exact:true});
  await canvasTitle.waitFor();
  const card = page.locator("[data-canvas-node]").first();
  await card.waitFor();
  console.log("PASS query to linked canvas");
  const path = "/api/notes/canvases/" + canvas.id;
  let attempts = 0;
  await page.route("**" + path, async route => {
    attempts++;
    await route.fulfill({status:503, json:{error:"offline"}});
  });
  await canvasTitle.fill("Fault test");
  const retry = page.getByRole("button", {name:/^(Thử lại|Retry)$/});
  await retry.waitFor();
  await sleep(1200);
  assert.equal(attempts, 1);
  await page.unroute("**" + path);
  await Promise.all([waitSave(path), retry.click()]);
  assert.equal((await vault()).canvases[0].title, "Fault test");
  console.log("PASS no retry loop and manual recovery");
  const readPosition = () => card.evaluate(el => parseFloat(el.style.left));
  const x = await readPosition();
  const box = await card.boundingBox();
  await page.mouse.move(box.x + 40, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 130, box.y + 100, {steps: 4});
  await page.mouse.up();
  await page.waitForFunction(old => parseFloat(document.querySelector("[data-canvas-node]").style.left) !== old, x);
  const moved = await readPosition();
  await page.keyboard.press("Control+z");
  await page.waitForFunction(old => parseFloat(document.querySelector("[data-canvas-node]").style.left) === old, x);
  await page.keyboard.press("Control+y");
  await page.waitForFunction(pos => parseFloat(document.querySelector("[data-canvas-node]").style.left) === pos, moved);
  await Promise.all([waitSave(path), page.keyboard.press("Control+s")]);
  await page.goto("/notes?canvasId=" + canvas.id);
  await card.waitFor();
  assert.equal(await readPosition(), moved);
  console.log("PASS drag, undo, redo, Ctrl+S, reload");
  let writes = 0;
  await page.route("**" + path, async route => {
    writes++;
    if (writes === 1) await sleep(1200);
    await route.continue();
  });
  await canvasTitle.fill("Slow");
  await Promise.all([page.waitForRequest(r => r.url().endsWith(path) && r.method() === "PATCH"), canvasTitle.press("Control+s")]);
  await canvasTitle.fill("Latest");
  await canvasTitle.press("Control+s");
  await sleep(2000);
  assert.equal((await vault()).canvases[0].title, "Latest");
  assert.equal(writes, 2);
  await page.unroute("**" + path);
  console.log("PASS delayed first write cannot overwrite a later save");

  const xmlPage = name => '<diagram name="' + name + '"><mxGraphModel><root>' +
    '<mxCell id="0"/><mxCell id="1" parent="0" value="Layer X"/>' +
    '<mxCell id="2" vertex="1" parent="1" value="Imported"><mxGeometry x="70" y="60" width="120" height="60"/></mxCell>' +
    '</root></mxGraphModel></diagram>';
  await Promise.all([waitSave(path), page.locator('input[accept*=".drawio,"]').first().setInputFiles({
    name:"workflow.drawio", mimeType:"application/xml",
    buffer:Buffer.from("<mxfile>" + xmlPage("First") + xmlPage("Second") + "</mxfile>"),
  })]);
  const model = (await vault()).canvases[0].data;
  assert.equal(model.nodes.length, 2);
  assert.equal(model.pwPages.length, 2);
  assert.equal(model.pwPages[1].layers[0].name, "Layer X");
  console.log("PASS multi-page draw.io import with existing content");

  const nodes = Array.from({length:2000}, (_, i) => ({
    id:"n"+i, type:"text", text:String(i), pwShape:"rect",
    x: (i % 50)*200, y: Math.floor(i/50)*120, width:140, height:85,
  }));
  const edges = Array.from({length:6000}, (_, i) => ({
    id:"edge"+i, fromNode:"n"+(i%2000), toNode:"n"+((i+1+50*Math.floor(i/2000))%2000),
  }));
  const {canvas:heavy} = await post("/api/notes/canvases", {title:"Large diagram", data:{nodes,edges}});
  await page.goto("/notes?canvasId=" + heavy.id);
  const board = page.locator("[data-canvas-board]");
  await card.waitFor();
  const mountCount = await page.locator("[data-canvas-node]").count();
  assert.ok(mountCount > 0 && mountCount < 250);
  const bounds = await board.boundingBox();
  const offset = () => board.evaluate(el => parseFloat(el.style.backgroundPositionX));
  const start = await offset();
  await page.mouse.move(bounds.x+350, bounds.y+200);
  await page.mouse.down({button:"middle"});
  await page.evaluate(() => {
    window.panFrames = [];
    const tick = now => {
      window.panFrames.push(now);
      window.panFrameId = requestAnimationFrame(tick);
    };
    window.panFrameId = requestAnimationFrame(tick);
  });
  await page.mouse.move(bounds.x+50,bounds.y+100,{steps:60});
  await page.mouse.up({button:"middle"});
  await page.waitForFunction(x => parseFloat(document.querySelector("[data-canvas-board]").style.backgroundPositionX) < x-285, start);
  const frames = await page.evaluate(() => {
    cancelAnimationFrame(window.panFrameId);
    const timestamps = window.panFrames;
    return timestamps.slice(1).map((t,i) => t - timestamps[i]).sort((a,b) => a-b);
  });
  console.log("Pan frame intervals (ms)", { samples:frames.length,
    p50: frames[Math.floor(frames.length * 0.5)], p95: frames[Math.floor(frames.length * 0.95)] });
  console.log("PASS pan with 2,000 nodes / 6,000 connectors, initial mounted cards:", mountCount);
  const { note: large } = await post("/api/notes", {title:"Large",content:"markdown ".repeat(11000)});
  await page.goto("/notes?noteId=" + large.id);
  await title.waitFor();
  await title.fill("Large updated");
  await Promise.all([waitSave("/api/notes/" + large.id), page.locator('button[title="New Note"]').click()]);
  const actual = (await vault()).notes.find(n => n.id === large.id);
  assert.equal(actual.title, "Large updated");
  assert.equal(actual.content, large.content);
  assert.deepEqual(errors, []);
  console.log("PASS tab switch with 99KB note, no browser exceptions");
} catch (error) {
  if (page) console.error(page.url(), (await page.locator("body").innerText()).slice(0,800));
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exit = new Promise(resolve => server.once("exit", resolve));
    server.kill();
    await exit;
  }
  rmSync(dir, { recursive:true, force:true, maxRetries:3 });
}
