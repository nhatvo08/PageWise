import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  actionApprovalRegistry,
  aiToolRegistry,
  aiTaskRegistry,aiTaskGroupRegistry,
  buildScopedTools,
  createRegistry,
  detectFormatByFileName,
  documentAdapterRegistry,
  documentFormatRegistry,
  findActionApprovalByKind,
  matchRegisteredSlashCommand,
  rerankerRegistry,
  retrievalStrategyRegistry,
  shapeCategoryRegistry,
  shapePackRegistry,
  shapeRegistry,
  slashCommandRegistry,
  studioGeneratorRegistry,
  toolCallRecoveryRegistry,
  type ActionApprovalPlugin,
  type DocumentFormatDescriptor,
  type SlashCommandPlugin,
  type ToolPlugin,
} from "@/core";
import { ensureChatPluginsRegistered } from "@/features/chat/server";
import { ensureStudioPluginsRegistered } from "@/features/courses/server";
import { SLASH_COMMANDS, matchSlashCommand } from "@/features/chat";
import { detectFileType } from "@/lib/adapters";
import { ensureRetrievalPluginsRegistered } from "@/lib/ai/retrieval";

const ROOT = process.cwd();

function collectFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function extractImportSpecifiers(code: string): string[] {
  const specs: string[] = [];
  const regex = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;
  for (const match of code.matchAll(regex)) {
    specs.push(match[1]);
  }
  return specs;
}

describe("core plugin registry", () => {
  it("keeps hook sockets and the extension client barrel independent of server services", () => {
    for (const file of ["src/core/chat-hooks/index.ts", "src/features/chat-extensions/index.ts"]) {
      const code = fs.readFileSync(path.join(ROOT, file), "utf8");
      for (const spec of extractImportSpecifiers(code))
        expect(spec).not.toMatch(/node:|@\/db|\/server$|service|engines|meta-tools/);
    }
  });
  it("prevents duplicate IDs unless allowOverride is true", () => {
    const reg = createRegistry<{ id: string; value: number }>("test-dup");
    reg.register({ id: "alpha", value: 1 });
    expect(() => reg.register({ id: "alpha", value: 2 })).toThrow(/Duplicate plugin id/);

    const overrideReg = createRegistry<{ id: string; value: number }>("test-override", {
      allowOverride: true,
    });
    overrideReg.register({ id: "alpha", value: 1 });
    overrideReg.register({ id: "alpha", value: 2 });
    expect(overrideReg.require("alpha").value).toBe(2);
  });

  it("supports unregister cleanup only for the matching entry instance", () => {
    const reg = createRegistry<{ id: string; value: number }>("test-unreg", {
      allowOverride: true,
    });
    const disposeFirst = reg.register({ id: "a", value: 1 });
    reg.register({ id: "a", value: 2 });
    disposeFirst();
    expect(reg.get("a")?.value).toBe(2);
    expect(reg.unregister("a")).toBe(true);
    expect(() => reg.require("a")).toThrow(/not registered/);
  });

  it("merges scoped tools in order and respects isEnabled", async () => {
    const reg = createRegistry<ToolPlugin>("test-tools");
    reg.registerMany([
      {
        id: "second",
        scopes: ["reader"],
        description: "second",
        order: 20,
        build: () => ({ b: 2, shared: "from-second" }),
      },
      {
        id: "first",
        scopes: ["all"],
        description: "first",
        order: 10,
        build: () => ({ a: 1, shared: "from-first" }),
      },
      {
        id: "disabled",
        scopes: ["reader"],
        description: "disabled",
        isEnabled: () => false,
        build: () => ({ c: 3 }),
      },
      {
        id: "other-scope",
        scopes: ["standalone"],
        description: "standalone only",
        build: () => ({ d: 4 }),
      },
    ]);

    const tools = await buildScopedTools("reader", {}, reg);
    expect(tools).toEqual({ a: 1, b: 2, shared: "from-second" });
  });

  it("resolves approval handlers, slash commands, and document formats", () => {
    const approvals = createRegistry<ActionApprovalPlugin>("test-approvals");
    approvals.register({
      id: "note.create",
      kind: "create_note",
      description: "Create note",
      execute: (payload) => payload,
    });
    expect(findActionApprovalByKind("create_note", approvals)?.id).toBe("note.create");
    expect(findActionApprovalByKind("missing", approvals)).toBeUndefined();

    const commands = createRegistry<SlashCommandPlugin>("test-slash");
    commands.register({
      id: "sum",
      command: "/summarize",
      surfaces: ["reader"],
      labelVi: "Tóm tắt",
      labelEn: "Summarize",
      descVi: "",
      descEn: "",
      buildPrompt: (arg) => `SUM:${arg}`,
    });
    const hit = matchRegisteredSlashCommand("/SUMMARIZE ch1", "reader", commands);
    expect(hit?.cmd.id).toBe("sum");
    expect(hit?.arg).toBe("ch1");
    expect(matchRegisteredSlashCommand("/summarize", "standalone", commands)).toBeNull();

    const formats = createRegistry<DocumentFormatDescriptor>("test-formats");
    formats.register({
      id: "md",
      extensions: ["md", "markdown", "mdx"],
      mimeTypes: ["text/markdown"],
      label: "Markdown",
    });
    expect(detectFormatByFileName("notes/Chapter1.MDX", formats)?.id).toBe("md");
    expect(detectFormatByFileName("archive.zip", formats)).toBeNull();
  });
});

describe("architecture boundaries", () => {
  const forbiddenInCore = [
    /^@\/db(\/|$)/,
    /^(node:)?(fs|path)$/,
    /^better-sqlite3$/,
    /^@\/features\//,
    /^@\/lib\//,
  ];

  const forbiddenInClientBarrel = [
    /^@\/db(\/|$)/,
    /^(node:)?(fs|path)$/,
    /^better-sqlite3$/,
    /^@\/features\/[^/]+\/server$/,
  ];

  it("keeps src/core/ strictly client-safe and decoupled", () => {
    const coreFiles = collectFiles(path.join(ROOT, "src", "core"), [".ts", ".tsx"]);
    expect(coreFiles.length).toBeGreaterThanOrEqual(7);

    const violations: string[] = [];
    for (const file of coreFiles) {
      const code = fs.readFileSync(file, "utf8");
      for (const spec of extractImportSpecifiers(code)) {
        if (forbiddenInCore.some((re) => re.test(spec))) {
          violations.push(`${path.relative(ROOT, file)} -> ${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps feature client barrels (index.ts) free of server-only imports", () => {
    const featuresDir = path.join(ROOT, "src", "features");
    const violations: string[] = [];

    for (const entry of fs.readdirSync(featuresDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const barrel = path.join(featuresDir, entry.name, "index.ts");
      if (!fs.existsSync(barrel)) continue;
      const code = fs.readFileSync(barrel, "utf8");
      for (const spec of extractImportSpecifiers(code)) {
        if (forbiddenInClientBarrel.some((re) => re.test(spec))) {
          violations.push(`${path.relative(ROOT, barrel)} -> ${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("prevents new API routes from skipping withApiHandler", () => {
    const routes = collectFiles(path.join(ROOT, "src", "app", "api"), ["route.ts"]);
    const unexpected: string[] = [];
    for (const file of routes) {
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      const code = fs.readFileSync(file, "utf8");
      if (!code.includes("withApiHandler")) {
        unexpected.push(rel);
      }
    }
    expect(unexpected).toEqual([]);
  });

  it("registers built-in chat plugins and slash commands idempotently into src/core", () => {
    ensureChatPluginsRegistered();
    ensureChatPluginsRegistered();

    expect(aiToolRegistry.has("chat.document-tools")).toBe(true);
    expect(aiToolRegistry.has("chat.note-tools")).toBe(true);
    expect(aiToolRegistry.has("chat.study-tools")).toBe(true);
    expect(aiToolRegistry.has("chat.workspace-bridge-tools")).toBe(true);
    expect(actionApprovalRegistry.has("chat.note-action")).toBe(true);
    expect(actionApprovalRegistry.has("chat.workspace-action")).toBe(true);
    expect(toolCallRecoveryRegistry.has("chat.dsml-recovery")).toBe(true);

    expect(slashCommandRegistry.size()).toBeGreaterThanOrEqual(SLASH_COMMANDS.length);
    expect(matchSlashCommand("/summarize chapter 1")?.cmd.id).toBe("summarize");
    expect(matchSlashCommand("/SUMMARIZE ch2")?.arg).toBe("ch2");
  });

  it("registers document formats, adapters, studio generators, and retrieval plugins into src/core", () => {
    expect(detectFileType("book.pdf")).toBe("pdf");
    expect(detectFileType("notes.mdx")).toBe("md");
    expect(detectFileType("slides.PPTX")).toBe("pptx");
    expect(documentFormatRegistry.size()).toBeGreaterThanOrEqual(7);
    expect(documentAdapterRegistry.has("adapter.pdf")).toBe(true);
    expect(documentAdapterRegistry.has("adapter.epub")).toBe(true);

    ensureStudioPluginsRegistered();
    ensureStudioPluginsRegistered();
    expect(studioGeneratorRegistry.has("course.artifact")).toBe(true);
    for(const kind of ["slide_deck","data_table","slide_overview","infographic","timeline","interactive_report"])expect(studioGeneratorRegistry.has("course."+kind)).toBe(true);
    for(const type of ["csv","xlsx","code","file","image","audio","video"])expect(documentAdapterRegistry.has("adapter."+type)).toBe(true);

    ensureRetrievalPluginsRegistered();
    ensureRetrievalPluginsRegistered();
    expect(retrievalStrategyRegistry.has("retrieval.fts")).toBe(true);
    expect(retrievalStrategyRegistry.has("retrieval.vector")).toBe(true);
    expect(retrievalStrategyRegistry.has("retrieval.hybrid")).toBe(true);
    expect(rerankerRegistry.has("rerank.default")).toBe(true);

    // Shape library registries exist and are client-safe
    expect(shapeCategoryRegistry.name).toBe("shape-categories");
    expect(shapeRegistry.name).toBe("shapes");
    expect(shapePackRegistry.name).toBe("shape-packs");
  });
});

describe("AI Task Studio contracts",()=>{
  it("registers bilingual descriptors, valid groups and typed parameters",()=>{
    expect(aiTaskGroupRegistry.size()).toBeGreaterThanOrEqual(7);
    expect(aiTaskRegistry.size()).toBeGreaterThanOrEqual(29);
    for(const task of aiTaskRegistry.list()){
      expect(aiTaskGroupRegistry.has(task.group),task.id).toBe(true);
      expect(["chat","fast","vision","embedding"]).toContain(task.defaultRole);
      expect(["text","stream","structured","vision","embedding"]).toContain(task.kind);
      const params=task.taskParams??[];
      for(const row of [task,aiTaskGroupRegistry.require(task.group),...params]){
        for(const label of [row.labelVi,row.labelEn,row.descVi,row.descEn])expect(label.trim()).toBeTruthy();
      }
      expect(new Set(params.map(p=>p.key)).size).toBe(params.length);
      for(const p of params){
        if(p.type==="enum")expect(p.options?.map(o=>o.value)).toContain(p.defaultValue);
        else expect(typeof p.defaultValue).toBe(p.type);
        if(p.type==="number"){
          expect(p.defaultValue).toBeGreaterThanOrEqual(p.min??-Infinity);
          expect(p.defaultValue).toBeLessThanOrEqual(p.max??Infinity);
        }
      }
    }
  });

  it("keeps active role lookups inside the AI task runtime",()=>{
    const allowed=new Set(["src/lib/ai/provider-factory.ts","src/features/settings/routing-service.ts","src/features/settings/ai-task-runtime.ts","src/features/settings/test-connection.ts"]);
    const offenders=collectFiles(path.join(ROOT,"src"),[".ts",".tsx",".js",".mjs"]).filter(file=>{
      const relative=path.relative(ROOT,file).split(path.sep).join("/");
      return !allowed.has(relative)&&/\bgetActive(?:Chat|Fast|Embedding|Vision)Provider\b/.test(fs.readFileSync(file,"utf8"));
    });
    expect(offenders).toEqual([]);
  });
});
