// Run after npm run build. Verifies the full 0-AI Study Core E2E loop in Chromium.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const socket = createServer();
await new Promise((resolve) => socket.listen(0, host, resolve));
const { port } = socket.address();
await new Promise((resolve) => socket.close(resolve));
const baseURL = `http://${host}:${port}`;
const dir = mkdtempSync(join(tmpdir(), "pw-study-core-e2e-"));

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)],
  {
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      PAGEWISE_DATA_DIR: dir,
      PAGEWISE_BASIC_AUTH_USER: "",
      PAGEWISE_BASIC_AUTH_PASS: "",
    },
    stdio: "inherit",
    windowsHide: true,
  }
);

async function apiJson(path, init) {
  const res = await fetch(`${baseURL}${path}`, {
    ...init,
    headers: {
      origin: baseURL,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${init?.method || "GET"} ${path} failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

let browser;
try {
  for (let i = 0; i < 120; i++) {
    assert.equal(server.exitCode, null, "Next server exited prematurely");
    if (await fetch(`${baseURL}/api/health`).then((r) => r.ok).catch(() => false)) break;
    await sleep(250);
  }

  // 1. Ingest a Markdown document with zero AI providers configured
  const form = new FormData();
  const mdContent = `# Distributed Systems Study Notes\n\n## Consistency\n\n**Linearizability** is the strongest single-object consistency model.\n\n## Consensus\n\n**Raft** separates consensus into Leader Election and Log Replication.\n`;
  form.append(
    "file",
    new Blob([mdContent], { type: "text/markdown" }),
    "distributed-study.md"
  );
  const uploadRes = await fetch(`${baseURL}/api/documents`, {
    method: "POST",
    headers: { origin: baseURL },
    body: form,
  });
  assert.equal(uploadRes.status, 201, "Document upload should succeed offline");
  const doc = await uploadRes.json();
  assert.ok(doc?.id, "Uploaded document must have an ID");

  // 2. Create semantic highlights (blue definition, pink confusion, purple exam_focus)
  await apiJson("/api/highlights", {
    method: "POST",
    body: JSON.stringify({
      documentId: doc.id,
      color: "blue",
      selectedText: "Linearizability: strongest single-object consistency guarantee.",
      note: "Definition",
      unitIndex: 1,
      unitLabel: "Section 1",
    }),
  });
  await apiJson("/api/highlights", {
    method: "POST",
    body: JSON.stringify({
      documentId: doc.id,
      color: "pink",
      selectedText: "Leader Election timeout randomization avoids split votes.",
      note: "Need intuition on election timeout bounds",
      unitIndex: 1,
      unitLabel: "Section 1",
    }),
  });
  await apiJson("/api/highlights", {
    method: "POST",
    body: JSON.stringify({
      documentId: doc.id,
      color: "purple",
      selectedText: "Raft separates consensus into Leader Election and Log Replication.",
      note: "Exam focus",
      unitIndex: 1,
      unitLabel: "Section 1",
    }),
  });

  // 3. Compile Highlights Note (0-AI)
  const compiled = await apiJson("/api/notes", {
    method: "POST",
    body: JSON.stringify({
      action: "compile_highlights",
      documentId: doc.id,
      groupBy: "semantic_role",
      locale: "en",
    }),
  });
  assert.equal(compiled.highlightCount, 3);
  assert.ok(compiled.note?.id);

  // 4. Create Manual Concepts & Link Prerequisite Edge
  const { concept: c1 } = await apiJson("/api/concepts", {
    method: "POST",
    body: JSON.stringify({
      documentId: doc.id,
      title: "Linearizability",
      shortDefinition: "Atomic single-object real-time ordering.",
      unitIndex: 1,
      extractionSource: "highlight",
    }),
  });
  const { concept: c2 } = await apiJson("/api/concepts", {
    method: "POST",
    body: JSON.stringify({
      documentId: doc.id,
      title: "Raft",
      shortDefinition: "Consensus protocol with Leader Election and Log Replication.",
      unitIndex: 1,
      extractionSource: "manual",
    }),
  });
  const { edge } = await apiJson("/api/concepts/edges", {
    method: "POST",
    body: JSON.stringify({
      sourceConceptId: c1.id,
      targetConceptId: c2.id,
      relationType: "prerequisite",
    }),
  });
  assert.ok(edge?.id);

  // 5. Generate Offline Quiz + Grade + Rubric Self-Grade
  const { quiz } = await apiJson("/api/quizzes", {
    method: "POST",
    body: JSON.stringify({
      mode: "offline",
      documentId: doc.id,
      scope: "book",
      count: 4,
      quizType: "mixed",
      locale: "en",
    }),
  });
  assert.equal(quiz.sourceType, "deterministic");
  assert.ok(quiz.questions.length >= 2);

  const answers = Object.fromEntries(
    quiz.questions.map((q) => [q.id, q.correctAnswer])
  );
  const { attempt } = await apiJson("/api/quizzes/grade", {
    method: "POST",
    body: JSON.stringify({ quizId: quiz.id, answers, locale: "en" }),
  });
  const pendingOpen = attempt.results.find(
    (r) => r.gradingStatus === "self_grade_pending"
  );
  if (pendingOpen) {
    const { attempt: graded } = await apiJson("/api/quizzes", {
      method: "PATCH",
      body: JSON.stringify({
        action: "submit_self_grade",
        quizId: quiz.id,
        attemptId: attempt.id,
        grades: { [pendingOpen.questionId]: 1 },
        locale: "en",
      }),
    });
    assert.ok(
      graded.results.every((r) => r.gradingStatus === "graded"),
      "All questions graded after self-grade"
    );
  }

  // 6. Generate Deterministic Mindmap & Manual Edit
  const { summary } = await apiJson("/api/summaries", {
    method: "POST",
    body: JSON.stringify({
      mode: "deterministic",
      documentId: doc.id,
      scope: "book",
      format: "study_guide",
      locale: "en",
    }),
  });
  assert.equal(summary.sourceType, "deterministic");
  assert.ok(summary.mermaidCode.trim().startsWith("mindmap"));

  // 7. Unified Offline Search across 5 entities
  const unified = await apiJson("/api/search", {
    method: "POST",
    body: JSON.stringify({
      mode: "unified",
      query: "Linearizability",
      limit: 20,
    }),
  });
  assert.ok(unified.hits.length >= 3, "Unified search should return multi-entity hits");
  assert.ok(unified.elapsedMs < 100, `Unified search fast (${unified.elapsedMs}ms)`);

  // 8. Browser UI E2E verification (0 console/page errors, Focus Mode toggle, Ctrl+K CommandPalette in Reader)
  const launchOpts = { headless: true };
  if (process.env.PW_BROWSER_CHANNEL) {
    launchOpts.channel = process.env.PW_BROWSER_CHANNEL;
  } else if (process.platform === "win32") {
    launchOpts.channel = "msedge";
  }
  browser = await chromium.launch(launchOpts);
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(15000);

  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.goto(`/reader/${doc.id}`);
  await page.locator('[data-self-study-focus="1"]').waitFor({ timeout: 10000 });

  // Verify Focus Mode is active (no AI provider configured)
  const focusAttr = await page
    .locator('[data-self-study-focus]')
    .getAttribute("data-self-study-focus");
  assert.equal(focusAttr, "1", "Reader should show 0-AI Focus active when no AI provider exists");

  // Open CommandPalette with Ctrl+K inside Reader and verify Unified Offline Search UI
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const searchInput = dialog.locator("input[type='text']");
  await searchInput.fill("Linearizability");
  await sleep(350);
  const dialogText = await dialog.innerText();
  assert.ok(
    dialogText.includes("Linearizability"),
    "CommandPalette should show unified offline search hits for Linearizability"
  );
  await page.keyboard.press("Escape");

  // Open Settings study-core section
  await page.goto("/settings?tab=study-core");
  await page.waitForLoadState("networkidle");

  // Open Mastery page and confirm Concept Edge panel renders cleanly
  await page.goto("/mastery");
  await page.waitForLoadState("networkidle");

  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join("; ")}`);
  assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join("; ")}`);

  console.log(
    `PASS 0-AI Study Core E2E (doc=${doc.id}, unifiedHits=${unified.hits.length}, searchMs=${unified.elapsedMs}ms, 0 page/console errors)`
  );
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  await sleep(400);
  rmSync(dir, { recursive: true, force: true });
}
