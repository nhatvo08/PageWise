import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import type { JsonCanvasNode } from "@/contracts";
import { getSqlite, resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { fuseWithRrf, lexicalRerankFallback, searchChunksFts } from "@/lib/ai/retrieval";
import { createInitialFsrsState, scheduleFlashcardReview } from "@/lib/learning/fsrs";
import {
  cullEdgesToViewport,
  cullNodesToViewport,
  getCollapsedHiddenNodeIds,
  getPanViewport,
} from "../../src/features/notes";
import { EVAL_BUDGETS } from "../config";
import {
  childEnvironment,
  clampScore,
  roundNum,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";
import { RAG_GOLDEN_LESSONS, RAG_GOLDEN_QUERIES } from "../datasets/rag-golden";

function medianMs(fn: () => void, runs = 11): number {
  fn(); // warm-up
  const samples = Array.from({ length: runs }, () => {
    const t0 = performance.now();
    fn();
    return performance.now() - t0;
  }).sort((a, b) => a - b);
  return roundNum(samples[Math.floor(runs / 2)], 2);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return roundNum(sorted[Math.max(0, idx)], 2);
}

function sumDirBytes(dir: string, extFilter?: RegExp): number {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += sumDirBytes(full, extFilter);
    else if (!extFilter || extFilter.test(entry.name)) {
      total += fs.statSync(full).size;
    }
  }
  return total;
}

export const performanceMicroSuite: EvalSuite = {
  id: "performance-micro",
  name: "Runtime Micro-Benchmarks",
  pillar: "performance",
  minTier: "quick",
  description:
    "Deterministic performance benchmarks for Notes Canvas (2k nodes/6k edges), RAG query p95 latency, and FSRS review throughput.",

  async run() {
    const start = performance.now();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-perf-"));
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;

    try {
      // 1. Notes Canvas benchmark (2,000 nodes, 6,000 edges, 120-frame pan)
      const nodes: JsonCanvasNode[] = Array.from({ length: 2000 }, (_, i) => ({
        type: i % 10 === 0 ? "group" : "text",
        id: String(i),
        x: (i % 50) * 190,
        y: Math.floor(i / 50) * 120,
        width: 160,
        height: 90,
        pwCollapsed: i % 10 === 0,
        pwParentId: i % 10 ? String(i - (i % 10)) : undefined,
      }));
      const edges = Array.from({ length: 6000 }, (_, i) => ({
        id: "e" + i,
        fromNode: String(i % 2000),
        toNode: String((i + 1 + 50 * Math.floor(i / 2000)) % 2000),
      }));
      const byId = new Map(nodes.map((n) => [n.id, n]));

      const canvasGroupScanMs = medianMs(() => {
        getCollapsedHiddenNodeIds(nodes);
      });

      const canvasPanCullingMs = medianMs(() => {
        let last: { x: number; y: number } | undefined;
        for (let i = 0; i < 120; i++) {
          const view = getPanViewport(
            { x: -i * 6, y: -i * 3, zoom: 1 },
            { width: 1280, height: 720 }
          );
          if (last && view.x === last.x && view.y === last.y) continue;
          cullNodesToViewport(nodes, view);
          cullEdgesToViewport(edges, byId, view);
          last = view;
        }
      });

      // 2. FSRS 500-review batch latency
      const fsrsBatchMs = medianMs(() => {
        const now = new Date();
        let state = createInitialFsrsState(now);
        for (let i = 0; i < 500; i++) {
          state = scheduleFlashcardReview(state, i % 5 === 0 ? "hard" : "good", now);
        }
      }, 7);

      // 3. RAG query p95 latency
      resetDbForTests();
      process.env.PAGEWISE_DATA_DIR = tmpDir;
      getSqlite();
      const doc = await ingestDocument({
        fileName: "perf-corpus.md",
        buffer: Buffer.from(
          "# Perf Corpus\n\n" +
            RAG_GOLDEN_LESSONS.map((l, i) => `## S${i}\n\n${l.body}`).join("\n\n"),
          "utf8"
        ),
      });

      // Warm up SQLite FTS5 page cache before collecting steady-state samples
      for (const q of RAG_GOLDEN_QUERIES) {
        const fts = searchChunksFts(doc.id, q.query, 12);
        const fused = fuseWithRrf(fts, [], 10);
        lexicalRerankFallback(q.query, fused, 5);
      }

      const ragSamples: number[] = [];
      for (let round = 0; round < 3; round++) {
        for (const q of RAG_GOLDEN_QUERIES) {
          const t0 = performance.now();
          const fts = searchChunksFts(doc.id, q.query, 12);
          const fused = fuseWithRrf(fts, [], 10);
          lexicalRerankFallback(q.query, fused, 5);
          ragSamples.push(performance.now() - t0);
        }
      }
      const ragP95Ms = percentile(ragSamples, 95);

      const gates: EvalGate[] = [
        {
          id: "perf.canvas.group_scan",
          label: `Canvas 2k-node group scan <= ${EVAL_BUDGETS.performance.maxCanvasGroupScanMs}ms`,
          passed: canvasGroupScanMs <= EVAL_BUDGETS.performance.maxCanvasGroupScanMs,
          severity: "hard",
          details: `${canvasGroupScanMs}ms median`,
        },
        {
          id: "perf.canvas.pan_culling",
          label: `Canvas 120-frame pan culling <= ${EVAL_BUDGETS.performance.maxCanvasPanCullingMs}ms`,
          passed: canvasPanCullingMs <= EVAL_BUDGETS.performance.maxCanvasPanCullingMs,
          severity: "hard",
          details: `${canvasPanCullingMs}ms median`,
        },
        {
          id: "perf.rag.p95",
          label: `RAG local retrieval p95 <= ${EVAL_BUDGETS.performance.maxRagQueryP95Ms}ms`,
          passed: ragP95Ms <= EVAL_BUDGETS.performance.maxRagQueryP95Ms,
          severity: "hard",
          details: `${ragP95Ms}ms p95`,
        },
        {
          id: "perf.fsrs.batch",
          label: `FSRS 500-review batch <= ${EVAL_BUDGETS.performance.maxFsrsBatchMs}ms`,
          passed: fsrsBatchMs <= EVAL_BUDGETS.performance.maxFsrsBatchMs,
          severity: "soft",
          details: `${fsrsBatchMs}ms median`,
        },
      ];

      const metrics: EvalMetric[] = [
        {
          id: "perf.canvas.group_scan_ms",
          label: "Canvas 2k Group Scan (median)",
          value: canvasGroupScanMs,
          unit: "ms",
          direction: "lower",
          deltaMode: "percent",
          warnDelta: 35,
          failDelta: 80,
          minAbsDelta: 3,
          target: `<=${EVAL_BUDGETS.performance.maxCanvasGroupScanMs}ms`,
        },
        {
          id: "perf.canvas.pan_culling_ms",
          label: "Canvas 120-Frame Pan Culling (median)",
          value: canvasPanCullingMs,
          unit: "ms",
          direction: "lower",
          deltaMode: "percent",
          warnDelta: 35,
          failDelta: 80,
          minAbsDelta: 6,
          target: `<=${EVAL_BUDGETS.performance.maxCanvasPanCullingMs}ms`,
        },
        {
          id: "perf.rag.query_p95_ms",
          label: "RAG Query Latency (p95)",
          value: ragP95Ms,
          unit: "ms",
          direction: "lower",
          deltaMode: "percent",
          warnDelta: 40,
          failDelta: 100,
          minAbsDelta: 5,
          target: `<=${EVAL_BUDGETS.performance.maxRagQueryP95Ms}ms`,
        },
        {
          id: "perf.fsrs.batch_500_ms",
          label: "FSRS 500-Review Batch (median)",
          value: fsrsBatchMs,
          unit: "ms",
          direction: "lower",
          deltaMode: "percent",
          warnDelta: 40,
          minAbsDelta: 5,
          target: `<=${EVAL_BUDGETS.performance.maxFsrsBatchMs}ms`,
        },
      ];

      const ratioScore = (val: number, budget: number) =>
        Math.max(0, Math.min(1, 1 - Math.max(0, val - budget * 0.5) / budget));

      const score = clampScore(
        ratioScore(canvasGroupScanMs, EVAL_BUDGETS.performance.maxCanvasGroupScanMs) * 25 +
          ratioScore(canvasPanCullingMs, EVAL_BUDGETS.performance.maxCanvasPanCullingMs) * 30 +
          ratioScore(ragP95Ms, EVAL_BUDGETS.performance.maxRagQueryP95Ms) * 30 +
          ratioScore(fsrsBatchMs, EVAL_BUDGETS.performance.maxFsrsBatchMs) * 15
      );

      const allHardPassed = gates
        .filter((g) => g.severity === "hard")
        .every((g) => g.passed);

      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: allHardPassed ? "pass" : "fail",
        durationMs: Math.round(performance.now() - start),
        score,
        metrics,
        gates,
      };
    } finally {
      resetDbForTests();
      if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
      else process.env.PAGEWISE_DATA_DIR = prevDataDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  },
};

export const performanceRuntimeSuite: EvalSuite = {
  id: "performance-runtime",
  name: "Bundle Footprint & Server Latency",
  pillar: "performance",
  minTier: "standard",
  description:
    "Measures `.next/static` JS/CSS bundle size, isolated Next.js production cold-start time, and local API TTFB p95.",

  async run(ctx) {
    const start = performance.now();
    const nextStaticDir = path.join(ctx.rootDir, ".next", "static");
    const nextBuildIdPath = path.join(ctx.rootDir, ".next", "BUILD_ID");

    if (!fs.existsSync(nextStaticDir) || !fs.existsSync(nextBuildIdPath)) {
      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: "fail",
        durationMs: Math.round(performance.now() - start),
        score: 0,
        metrics: [],
        gates: [
          {
            id: "perf.runtime.build_present",
            label: "Production `.next` build exists",
            passed: false,
            severity: "hard",
            details: "Run `npm run build` (or run via standard tier after functional suite).",
          },
        ],
      };
    }

    const staticJsKb = roundNum(sumDirBytes(nextStaticDir, /\.js$/) / 1024, 1);
    const staticCssKb = roundNum(sumDirBytes(nextStaticDir, /\.css$/) / 1024, 1);

    // Measure isolated production server cold-start & API TTFB p95
    const host = "127.0.0.1";
    const sock = createServer().listen(0, host);
    await once(sock, "listening");
    const port = (sock.address() as { port: number }).port;
    await new Promise<void>((resolve) => sock.close(() => resolve()));

    const origin = `http://${host}:${port}`;
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-srv-"));
    const coldStartBegin = performance.now();
    const app = spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)],
      {
        cwd: ctx.rootDir,
        env: {
          ...childEnvironment(),
          PAGEWISE_DATA_DIR: dataDir,
          PAGEWISE_HOST: host,
          PAGEWISE_SECRET: "",
        },
        stdio: "ignore",
        windowsHide: true,
      }
    );

    let coldStartMs = 0;
    let ready = false;
    let failedRequests = 0;
    const ttfbSamples: number[] = [];

    try {
      for (let i = 0; i < 60; i++) {
        if (app.exitCode !== null) break;
        const ok = await fetch(origin + "/api/health")
          .then((r) => r.ok)
          .catch(() => false);
        if (ok) {
          ready = true;
          coldStartMs = Math.round(performance.now() - coldStartBegin);
          break;
        }
        await sleep(250);
      }

      if (ready) {
        // Warm up both routes twice so lazy route loading, SQLite prepared statements,
        // and V8 JIT settle before steady-state latency measurement.
        for (let w = 0; w < 2; w++) {
          for (const route of ["/api/health", "/api/notes"]) {
            const warm = await fetch(origin + route);
            await warm.text();
          }
        }

        // Collect 40 samples so p95 reflects a genuine 95th percentile instead of max (p100)
        // and stays resilient to a single shared-CI VM CPU-steal or GC pause.
        for (let i = 0; i < 40; i++) {
          const t0 = performance.now();
          const res = await fetch(origin + (i % 2 === 0 ? "/api/health" : "/api/notes"));
          await res.text();
          if (!res.ok) failedRequests += 1;
          ttfbSamples.push(performance.now() - t0);
        }
      }
    } finally {
      if (app.exitCode === null && !app.signalCode) {
        const exited = once(app, "exit");
        app.kill();
        await exited;
      }
      fs.rmSync(dataDir, { recursive: true, force: true });
    }

    const apiP50Ms = percentile(ttfbSamples, 50);
    const apiP95Ms = percentile(ttfbSamples, 95);
    const apiMaxMs = percentile(ttfbSamples, 100);

    const gates: EvalGate[] = [
      {
        id: "perf.bundle.js_budget",
        label: `Static JS bundle <= ${EVAL_BUDGETS.performance.maxNextStaticJsKb} KB`,
        passed: staticJsKb <= EVAL_BUDGETS.performance.maxNextStaticJsKb,
        severity: "hard",
        details: `${staticJsKb} KB JS, ${staticCssKb} KB CSS`,
      },
      {
        id: "perf.server.cold_start",
        label: `Server cold-start <= ${EVAL_BUDGETS.performance.maxServerColdStartMs}ms`,
        passed: ready && coldStartMs <= EVAL_BUDGETS.performance.maxServerColdStartMs,
        severity: "hard",
        details: ready ? `${coldStartMs}ms` : "Server failed to become healthy",
      },
      {
        id: "perf.api.p95",
        label: `Local API TTFB p95 <= ${EVAL_BUDGETS.performance.maxApiHealthP95Ms}ms`,
        passed:
          ready &&
          failedRequests === 0 &&
          ttfbSamples.length > 0 &&
          apiP95Ms <= EVAL_BUDGETS.performance.maxApiHealthP95Ms,
        severity: "hard",
        details:
          failedRequests > 0
            ? `${failedRequests}/${ttfbSamples.length} requests returned non-2xx`
            : `${apiP95Ms}ms p95 (p50=${apiP50Ms}ms, max=${apiMaxMs}ms) over ${ttfbSamples.length} requests`,
      },
    ];

    const metrics: EvalMetric[] = [
      {
        id: "perf.bundle.static_js_kb",
        label: "Next.js Static JS Footprint",
        value: staticJsKb,
        unit: "KB",
        direction: "lower",
        deltaMode: "percent",
        warnDelta: 5,
        failDelta: 15,
        target: `<=${EVAL_BUDGETS.performance.maxNextStaticJsKb} KB`,
      },
      {
        id: "perf.bundle.static_css_kb",
        label: "Next.js Static CSS Footprint",
        value: staticCssKb,
        unit: "KB",
        direction: "lower",
        deltaMode: "percent",
        warnDelta: 10,
      },
      {
        id: "perf.server.cold_start_ms",
        label: "Production Server Cold Start",
        value: coldStartMs,
        unit: "ms",
        direction: "lower",
        deltaMode: "percent",
        warnDelta: 30,
        minAbsDelta: 1500,
        target: `<=${EVAL_BUDGETS.performance.maxServerColdStartMs}ms`,
      },
      {
        id: "perf.api.ttfb_p95_ms",
        label: "Local API TTFB (p95)",
        value: apiP95Ms,
        unit: "ms",
        direction: "lower",
        deltaMode: "percent",
        warnDelta: 35,
        minAbsDelta: 20,
        target: `<=${EVAL_BUDGETS.performance.maxApiHealthP95Ms}ms`,
      },
    ];

    const allHardPassed = gates.every((g) => g.passed);
    const score = clampScore(
      (staticJsKb <= EVAL_BUDGETS.performance.maxNextStaticJsKb ? 40 : 15) +
        (ready && coldStartMs <= EVAL_BUDGETS.performance.maxServerColdStartMs ? 30 : 0) +
        (ready && failedRequests === 0 && apiP95Ms <= EVAL_BUDGETS.performance.maxApiHealthP95Ms ? 30 : 0)
    );

    return {
      suiteId: this.id,
      name: this.name,
      pillar: this.pillar,
      minTier: this.minTier,
      status: allHardPassed ? "pass" : "fail",
      durationMs: Math.round(performance.now() - start),
      score,
      metrics,
      gates,
    };
  },
};
