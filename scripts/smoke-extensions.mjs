// Run after npm run build. No provider credentials or user database required.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const host = "127.0.0.1";
const dir = mkdtempSync(join(tmpdir(),"pagewise-ext-smoke-"));
// Exercise upgrades against a real snapshot of the last pre-extension schema.
const migrationsFolder = join(dir,"previous");
mkdirSync(join(migrationsFolder,"meta"),{recursive:true});
const journal = JSON.parse(readFileSync(join("drizzle","meta","_journal.json"),"utf8"));
journal.entries = journal.entries.filter(e => e.idx <= 24);
for (const {tag} of journal.entries) copyFileSync(join("drizzle",tag+".sql"),join(migrationsFolder,tag+".sql"));
writeFileSync(join(migrationsFolder,"meta","_journal.json"),JSON.stringify(journal));
const old = new Database(join(dir,"pagewise.db"));
try {
  old.pragma("foreign_keys = OFF");
  migrate(drizzle(old),{migrationsFolder});
  const v1 = { schemaVersion:1,id:"legacy",name:"Legacy",version:"1.0.0",description:"Demo",
    tools:[{ name:"quote",description:"Quote",kind:"template",template:"> {{input}}" }] };
  old.prepare("INSERT INTO chat_plugins (id,manifest_json,enabled,updated_at) VALUES (?,?,1,1)").run("legacy",JSON.stringify(v1));
  old.prepare("INSERT INTO chat_skills (id,slug,name,instructions_markdown,created_at,updated_at) VALUES (?,?,?,?,1,1)")
    .run("old","existing","Existing","Retain this");
} finally { old.close(); }
const tool = {
  slug: "compound", name: "Compound interest", kind: "js_sandbox",
  inputSchema: { type: "object", properties: { rate: { type: "number" }, years: { type: "integer" } }, required: ["rate","years"] },
  config: { code: "return Math.round(100 * (1 + args.rate / 100) ** args.years)" },
};
const command = {
  slug: "compound", name: "Compound interest", mode: "workflow", argsSchema: tool.inputSchema,
  steps: [{ id: "calc", kind: "tool_call", tool: "compound", args: { rate: "{{input.rate}}", years: "{{input.years}}" } }],
};
const actions = [
  ["test_custom_tool_draft", { draft: { ...tool,config:{code:"throw Error('repair-me')"} }, sampleArgs: { rate: 10, years: 2 } }],
  ["test_custom_tool_draft", { draft: tool, sampleArgs: { rate: 10, years: 2 } }],
  ["propose_upsert_custom_tool", { draft: tool }],
  ["propose_upsert_command", { draft: command }],
];
let turn = 0;
let secretSent = false;
const demo = "fake-value-for-redaction";
const mock = createServer(async (req,res) => {
  if (req.url === "/echo") {
    secretSent = req.headers.authorization === "Bearer " + demo;
    res.setHeader("content-type","application/json");
    return res.end(JSON.stringify({ header: req.headers.authorization }));
  }
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  if (!body.stream) {
    res.setHeader("content-type","application/json");
    return res.end(JSON.stringify({ model: "gpt-4o-mini", choices: [{ index: 0, message: { role: "assistant", content: "Test" }, finish_reason: "stop" }] }));
  }
  const next = actions[turn++];
  if (turn === 2) assert.match(raw,/repair-me/);
  if (turn === 3) assert.match(raw,/121/);
  if (next && !body.tools?.some(t => t.function.name === next[0])) console.error("Missing tool", next[0]);
  res.setHeader("content-type","text/event-stream");
  const send = (delta,finish_reason = null) => res.write("data: " + JSON.stringify({
    id: "msg"+turn, object: "chat.completion.chunk", created: 1, model: "gpt-4o-mini",
    choices: [{ index: 0, delta, finish_reason }],
  }) + "\n\n");
  send({ role: "assistant" });
  if (next) send({ tool_calls: [{ index: 0, id: "call_"+turn, type: "function",
    function: { name: next[0], arguments: JSON.stringify(next[1]) } }] });
  else send({ content: "Ready for review" });
  send({},next ? "tool_calls" : "stop");
  res.end("data: [DONE]\n\n");
}).listen(0,host);
await once(mock,"listening");
const local = "http://" + host + ":" + mock.address().port;
const socket = createServer().listen(0,host);
await once(socket,"listening");
const port = socket.address().port;
await new Promise(resolve => socket.close(resolve));
const origin = "http://" + host + ":" + port;
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","-H",host,"-p",String(port)], {
  windowsHide: true, stdio: "inherit", env: { ...process.env, PAGEWISE_DATA_DIR: dir,
    PAGEWISE_SECRET: "", PAGEWISE_ALLOW_LOCAL_HTTP: "1", PAGEWISE_BASIC_AUTH_USER: "", PAGEWISE_BASIC_AUTH_PASS: "" },
});
async function api(path,body,method = body ? "POST" : "GET") {
  const response = await fetch(origin + "/api/" + path, { method, headers: { origin, "content-type":"application/json" },
    body: JSON.stringify(body) });
  const text = await response.text();
  assert.ok(response.ok, path + " " + response.status + " " + text.slice(0,300));
  return path === "chat/stream" || path === "ai/chat" ? text : JSON.parse(text);
}
const ext = "chat/extensions";
let browser, page;
try {
  for (let i = 0; i < 80; i++) {
    if (await fetch(origin+"/api/health").then(r => r.ok).catch(() => false)) break;
    await sleep(400);
  }
  assert.equal((await api("chat/plugins")).plugins[0].manifest.schemaVersion,1);
  assert.equal((await api(ext)).skills.find(r => r.id === "old").spec.instructionsMarkdown,"Retain this");
  console.log("Existing v1 plugin and skill survived migration 0025");
  const { id: providerId } = await api("settings/providers", { name: "Local smoke", providerType: "openai-compatible",
    baseUrl: local+"/v1", apiKey: "demo-test-only", model: "gpt-4o-mini", isDefaultChat: true });
  const { session } = await api("chat/sessions", { providerId, title: "Extension smoke", settings: { workspaceTools: true } });
  const chat = message => api("chat/stream",{ sessionId: session.id, providerId, message, runtimeOptions: { workspaceTools: true } });
  const events = await chat("Tạo và thử công cụ tính lãi kép và lệnh /compound với --rate và --years");
  console.log("Provider requests",turn,"stream ended",events.slice(-340));
  assert.match(events,/upsert_custom_tool/);
  assert.match(events,/upsert_command/);
  browser = await chromium.launch(
    process.env.CHROMIUM_EXECUTABLE_PATH
      ? { headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : process.platform === "win32"
        ? { headless: true, channel: "msedge" }
        : { headless: true }
  );
  page = await browser.newPage({ viewport: { width: 1360, height: 920 } });
  page.setDefaultTimeout(12000);
  page.on("pageerror",e => console.error("Page error",e.message));
  await page.goto(origin + "/chat?session=" + session.id);
  await page.getByText(/Kiểm thử đạt|Test passed/).first().waitFor();
  const approve = page.getByRole("button",{ name: /Duyệt và kích hoạt|Approve and activate/ });
  for (let i=0;i<2;i++) {
    const done = page.waitForResponse(r => r.url().endsWith("/extensions/approve"));
    await approve.first().click();
    assert.equal((await done).status(),200);
  }
  const input = page.locator("textarea:visible").last();
  await input.fill("/compound ");
  await page.getByLabel("rate",{ exact:false }).last().fill("10");
  await page.getByLabel("years",{ exact:false }).last().fill("2");
  const submitted = page.waitForResponse(r => r.url().endsWith("/api/chat/stream") && r.request().method() === "POST");
  await input.press("Enter");
  const workflow = await (await submitted).text();
  assert.match(workflow,/1\/1/);
  assert.match(workflow,/121/);
  console.log("Self-test, both approvals and typed workflow passed");
  const form = new FormData();
  form.set("file",new File(["# Interest\nCompound interest."],"finance.md"));
  const upload = await fetch(origin + "/api/documents",{ method:"POST",headers:{origin},body:form });
  assert.equal(upload.status,201);
  const { id: documentId } = await upload.json();
  const reader = await api("ai/sessions",{documentId});
  const result = await api("ai/chat",{ documentId,sessionId:reader.session.id,providerId,
    message:"/compound --rate=10 --years=2",streamFormat:"events",runtimeOptions:{agenticTools:true} });
  assert.match(result,/121/);
  assert.match(result,/custom_compound/);
  console.log("Reader workflow passed");
  const studio = page.locator("section[aria-label='Extension Studio']");
  async function openStudio() {
    await page.locator('[title="Tùy chỉnh Chat AI"],[title="AI Chat Preferences"]').first().click();
    await page.getByText("Extension Studio",{exact:true}).first().click();
    await studio.waitFor();
  }
  await openStudio();
  const allowedDomains = [host];
  await studio.getByRole("button",{ name:/Khóa bí mật|Secrets/ }).click();
  await studio.getByLabel(/Tên khóa|Key name/).fill("DEMO_API_KEY");
  await studio.getByLabel(/Tên miền được phép|Allowed domains/).fill(host);
  await studio.getByLabel(/Giá trị mới|New value/).fill(demo);
  await studio.getByRole("button",{name:/^Lưu$|^Save$/}).click();
  await studio.getByText(/DEMO_API_KEY ·/).waitFor();
  await studio.locator("nav button").first().click();
  await studio.getByRole("button",{name:/Thêm mới|New/}).click();
  await studio.getByLabel(/^(Loại|Type)/).first().selectOption("http");
  const draft = { kind:"http",slug:"echo",name:"Echo",config:{ url:local+"/echo",allowedDomains,headers:{Authorization:"Bearer {{secret.DEMO_API_KEY}}"} } };
  await studio.getByLabel(/http · JSON/).fill(JSON.stringify(draft.config));
  await studio.getByLabel(/http · JSON/).blur();
  await studio.getByLabel(/Gửi yêu cầu HTTP thật|Send a live HTTP/).check();
  const tested = page.waitForResponse(r => r.url().endsWith("/tools/test"));
  await studio.getByRole("button",{name:/Chạy thử|Run test/}).click();
  const report = await (await tested).json();
  assert.ok(secretSent && report.ok && report.output.header === "Bearer [REDACTED]");
  assert.ok(!JSON.stringify(await api(ext)).includes(demo));
  await studio.getByText(/Bearer \[REDACTED\]/).waitFor();
  assert.ok(!(await studio.innerText()).includes(demo));
  console.log("HTTP injection and redaction passed");
  await api(ext,{ enableCli:true,commands:["git"] },"PATCH");
  const spec = { slug:"status",name:"Git status",kind:"cli",config:{ command:"git",args:["status","--short"] } };
  await api(ext+"/tools",{ spec,enabled:true });
  await api(ext+"/commands",{ spec:{ slug:"git-test",name:"Git",mode:"workflow",steps:[{kind:"tool_call",tool:"status",id:"status"}] },enabled:true });
  const cli = await chat("/git-test");
  assert.match(cli,/execute_cli_tool/);
  const messages = (await api("chat/sessions?sessionId="+session.id)).messages;
  const message = messages.at(-1);
  const card = message.parts.find(p => p.type === "action-card");
  const confirmation = { messageId:message.id,cardId:card.id,decision:"execute" };
  await page.goto(origin + "/chat?session=" + session.id);
  const confirmed = page.waitForResponse(r => r.url().endsWith("/extensions/approve"));
  await page.getByRole("button",{ name:/Duyệt và chạy|Approve and run/ }).click();
  const output = await (await confirmed).json();
  assert.equal(output.output.exitCode,0);
  await assert.rejects(api(ext+"/approve",confirmation),/409/);
  console.log("Git confirmation and replay protection passed");
  await openStudio();
  await studio.getByRole("button",{name:/Plugin/}).click();
  await studio.locator("button:not([data-playbook])",{ hasText:/^Cài đặt$|^Install$/ }).first().click();
  await studio.getByText(/Đã cài|Installed/).first().waitFor();
  page.on("dialog",d => d.accept());
  const sync = async name => {
    const done = page.waitForResponse(r => r.url().endsWith("/extensions/sync"));
    await studio.getByRole("button",{name}).click();
    assert.equal((await done).status(),200);
  };
  await sync(/Xuất ra thư mục|Export to folder/);
  const file = join(dir,"plugins","web-api.pagewise.json");
  writeFileSync(file,JSON.stringify({ ...JSON.parse(readFileSync(file,"utf8")),name:"Local edit" }));
  await sync(/Đồng bộ từ thư mục|Import from folder/);
  await studio.getByText("Local edit").waitFor();
  console.log("Gallery and local sync passed");
  await api(ext+"/hooks",{ enabled:true,spec:{ slug:"clean",name:"Clean",event:"after_response",
    actionKind:"js_sandbox",config:{code:"return args.replace('Ready for review','Filtered response')"} } });
  const after = await chat("Check final response filter");
  assert.match(after,/Filtered response/);
  assert.doesNotMatch(after,/Ready for review/);
  const persisted = (await api("chat/sessions?sessionId="+session.id)).messages.at(-1);
  assert.match(persisted.content,/Filtered response/);
  assert.doesNotMatch(JSON.stringify(persisted.parts),/Ready for review/);
  console.log("Live and persisted response hook passed");
  await studio.getByRole("button",{name:/Tạo bằng AI|Build with AI/}).click();
  await page.waitForFunction(() => [...document.querySelectorAll("textarea")].some(el => el.value.startsWith("/extension-architect")));
  console.log("Extension Architect handoff passed");
} catch (e) {
  if (page) console.error((await page.locator("body").innerText()).slice(-1300));
  throw e;
} finally {
  await browser?.close();
  if (app.exitCode === null && !app.signalCode) {
    const exit = once(app,"exit");
    app.kill();
    await exit;
  }
  mock.close();
  rmSync(dir,{recursive:true,force:true});
}
