import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildSandboxedArtifactDoc,
  buildVersionedStudioArtifacts,
  detectStudioArtifactsInMarkdown,
  parseFenceInfo,
} from "@/features/artifacts";
import {
  createArtifactRevision,
  deleteArtifactRevision,
  listArtifactRevisions,
} from "@/features/artifacts/server";

describe("Artifact Studio Phase 1 — Parser, Streaming & Sandbox", () => {
  it("parses code fence metadata attributes (title, id, artifact)", () => {
    const meta = parseFenceInfo('tsx title="Sales Dashboard" id="sales-dash"');
    expect(meta.lang).toBe("tsx");
    expect(meta.title).toBe("Sales Dashboard");
    expect(meta.id).toBe("sales-dash");
    expect(meta.explicitArtifact).toBe(true);
  });

  it("detects React JSX/TSX, HTML, Markdown canvas, and groups versions by id", () => {
    const md1 = [
      '```tsx title="Counter App" id="counter-app"',
      "export default function Counter() {",
      "  const [n, setN] = useState(0);",
      "  return <button onClick={() => setN(n + 1)}>{n}</button>;",
      "}",
      "```",
    ].join("\n");

    const md2 = [
      '```tsx title="Counter App v2" id="counter-app"',
      "export default function Counter() {",
      "  const [n, setN] = useState(10);",
      "  return <button onClick={() => setN(n + 2)}>{n}</button>;",
      "}",
      "```",
    ].join("\n");

    const a1 = detectStudioArtifactsInMarkdown(md1, { idPrefix: "m1:art" });
    const a2 = detectStudioArtifactsInMarkdown(md2, { idPrefix: "m2:art" });
    expect(a1).toHaveLength(1);
    expect(a1[0].kind).toBe("react");
    expect(a1[0].title).toBe("Counter App");
    expect(a1[0].artifactKey).toBe("counter-app");

    const versioned = buildVersionedStudioArtifacts([...a1, ...a2]);
    expect(versioned).toHaveLength(2);
    expect(versioned[0].version).toBe(1);
    expect(versioned[0].totalVersions).toBe(2);
    expect(versioned[1].version).toBe(2);
    expect(versioned[1].totalVersions).toBe(2);
  });

  it("detects unclosed streaming code fences when allowUnclosed is true", () => {
    const streamingMd = [
      "Here is your app:",
      '```html title="Live Chart" id="live-chart"',
      "<!doctype html><html><body><h1>Streaming...</h1>",
    ].join("\n");

    const closedOnly = detectStudioArtifactsInMarkdown(streamingMd, {
      allowUnclosed: false,
    });
    expect(closedOnly).toHaveLength(0);

    const withStreaming = detectStudioArtifactsInMarkdown(streamingMd, {
      allowUnclosed: true,
    });
    expect(withStreaming).toHaveLength(1);
    expect(withStreaming[0].isStreaming).toBe(true);
    expect(withStreaming[0].kind).toBe("html");
    expect(withStreaming[0].title).toBe("Live Chart");
  });

  it("builds sandboxed React doc with CDN allowlist and blocks CDNs in Strict mode", () => {
    const reactCode = `import React, { useState } from "react";
export default function Demo() {
  const [x, setX] = useState(1);
  return <div>{x}</div>;
}`;
    const normalDoc = buildSandboxedArtifactDoc({
      kind: "react",
      code: reactCode,
      artifactId: "a1",
      strictCsp: false,
    });
    expect(normalDoc).toContain("https://cdn.tailwindcss.com");
    expect(normalDoc).toContain("unpkg.com/react@18");
    expect(normalDoc).toContain("__pwArtifactEvent");
    expect(normalDoc).toContain("window.__PW_ROOT_COMPONENT__");

    const strictDoc = buildSandboxedArtifactDoc({
      kind: "react",
      code: reactCode,
      artifactId: "a1",
      strictCsp: true,
    });
    expect(strictDoc).toContain("default-src 'none'");
    expect(strictDoc).toContain("Strict / Offline Mode");
  });
});

describe("Artifact Studio Phase 1 — SQLite Revisions Persistence", () => {
  let tmpDir = "";
  const prevDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-artifacts-test-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const db = getDb();
    const now = Date.now();
    db.insert(schema.chatSessions)
      .values({
        id: "sess-art-1",
        kind: "standalone",
        title: "Artifact Test Session",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDataDir;
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("persists, increments version, lists, and deletes user artifact revisions", () => {
    const r1 = createArtifactRevision({
      sessionId: "sess-art-1",
      artifactKey: "counter-app",
      source: "user",
      kind: "react",
      codeLang: "tsx",
      title: "Counter App",
      content: "export default function Counter(){ return <div>1</div>; }",
    });
    expect(r1.version).toBe(1);
    expect(r1.source).toBe("user");

    const r2 = createArtifactRevision({
      sessionId: "sess-art-1",
      artifactKey: "counter-app",
      source: "user",
      kind: "react",
      codeLang: "tsx",
      title: "Counter App",
      content: "export default function Counter(){ return <div>2</div>; }",
    });
    expect(r2.version).toBe(2);

    const listed = listArtifactRevisions("sess-art-1");
    expect(listed).toHaveLength(2);
    expect(listed[0].id).toBe(r1.id);
    expect(listed[1].id).toBe(r2.id);

    deleteArtifactRevision(r1.id);
    expect(listArtifactRevisions("sess-art-1")).toHaveLength(1);
  });
});
