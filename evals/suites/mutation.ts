import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";
import type { computeNextConceptState, ConceptStateSnapshot, EvidenceTransitionInput } from "@/features/concepts/server";
import type { computeDelayedRetention, ReviewRetentionInput } from "@/lib/learning/retention";
import { Evidence } from "../core/evidence";
import { execCommand, nodeBinScript, type EvalSuite } from "../core";
import { isolated } from "../core/isolated";

const day = 86_400_000;
const now = day * 100;
function review(days: number, rating = "good", hintUsed = 0, card = "a"): ReviewRetentionInput {
  return { flashcardId: card, rating, hintUsed, reviewedAt: now - day * days };
}

export function retentionTests(fn: typeof computeDelayedRetention) {
  const cases: [ReviewRetentionInput[], number, number, number][] = [
    [[], 1, 0, 0],
    [[review(1)], 1, 0, 0],
    [[review(1), review(0)], 1, 1, 1],
    [[review(0), review(7)], 7, 1, 1],
    [[review(6), review(0)], 7, 0, 0],
    [[review(0.5), review(0)], 0, 0, 0],
    [[review(7), review(0, "easy", 1)], 7, 0, 0],
    [[review(7), review(0, "again")], 7, 1, 0],
    [[review(14), review(7, "again"), review(0)], 7, 1, 0],
    [[review(14), review(7, "good", 1), review(0)], 7, 1, 1],
    [[review(100), review(91)], 1, 0, 0],
    [[review(100), review(90)], 1, 1, 1],
    [[review(7), review(-1)], 1, 0, 0],
    [[review(7), review(0), review(10, "hard", 0, "b"), review(0, "again", 0, "b")], 1, 2, 1],
  ];
  return cases.every(([events, delay, eligible, passed]) => {
    const result = fn(events, now, delay);
    return result.passed === passed && result.eligible === eligible &&
      result.rate === (eligible ? Math.round(100 * passed / eligible) : null);
  });
}

export function masteryTests(fn: typeof computeNextConceptState) {
  const current: ConceptStateSnapshot = {
    stabilityDays: 2, difficulty: 5, retrievabilityCache: .7, nextReviewAt: null, lastUnassistedAt: null,
    masteryTier: "practicing", scaffoldLevel: 3, unassistedStreak: 0, transferPassedCount: 0,
    verifiedAt: null, calibrationSamples: 0, brierScoreEma: null, overconfidenceBias: 0,
  };
  const event: EvidenceTransitionInput = { eventType: "transfer_probe", outcomeScore: .7, assisted: false,
    learningMode: "deep_mastery", confidenceLevel: null, delayHoursSincePrev: 168 };
  type Case = [Partial<EvidenceTransitionInput>, ConceptStateSnapshot["masteryTier"], number?, Partial<ConceptStateSnapshot>?];
  const cases: Case[] = [
    [{}, "verified"], [{ assisted: true }, "practicing"], [{ eventType: "escape_hatch" }, "fragile"],
    [{ outcomeScore: null }, "practicing"], [{ outcomeScore: null }, "fragile", 1],
    [{ outcomeScore: NaN }, "practicing"], [{ outcomeScore: .69 }, "fragile"], [{}, "fragile", 1],
    [{}, "fragile", 0, { overconfidenceBias: .26, calibrationSamples: 5 }],
    [{}, "verified", 0, { overconfidenceBias: .25, calibrationSamples: 5 }],
    [{}, "verified", 0, { overconfidenceBias: .26, calibrationSamples: 4 }],
    [{ delayHoursSincePrev: 167 }, "practicing"], [{ eventType: "quiz_item" }, "practicing"],
    [{ delayHoursSincePrev: 0 }, "verified", 0, { masteryTier: "verified", verifiedAt: now - day }],
    [{ learningMode: "exam_cram", delayHoursSincePrev: 24 }, "cram_ready"],
    [{ learningMode: "exam_cram", delayHoursSincePrev: 23 }, "practicing"],
    [{ learningMode: "exam_cram", delayHoursSincePrev: 24, eventType: "quiz_item" }, "practicing"],
  ];
  return cases.every(([input, expected, issues = 0, state]) => {
    const result = fn({ ...current, ...state }, { ...event, ...input }, issues, now);
    return result.masteryTier === expected && result.verifiedAt ===
      (expected === "verified" ? state?.verifiedAt ?? now : null);
  });
}

const substitutions: Record<string, string> = {
  "===": "!==", ">": ">=", "<": "<=", ">=": ">", "!==": "===", "-": "+", "*": "/", "/": "*", "&&": "||", "||": "&&",
};

export function measureLogic(source: string, mastery: boolean) {
  const entry = mastery ? "computeNextConceptState" : "computeDelayedRetention";
  const targets = mastery ? ["resolveMasteryTier", entry] : [entry];
  const tree = ts.createSourceFile("logic.ts", source, ts.ScriptTarget.Latest, true);
  const branches: ts.Expression[] = [];
  const mutations: { start: number; end: number; text: string }[] = [];
  function walk(node: ts.Node) {
    if (ts.isIfStatement(node)) branches.push(node.expression);
    if (ts.isConditionalExpression(node)) branches.push(node.condition);
    if (ts.isBinaryExpression(node)) {
      const token = node.operatorToken;
      const text = substitutions[token.getText(tree)];
      if (text) mutations.push({ start: token.getStart(tree), end: token.end, text });
    }
    if (ts.isBreakStatement(node)) mutations.push({ start: node.getStart(tree), end: node.end, text: "" });
    ts.forEachChild(node, walk);
  }
  for (const name of targets) {
    const target = tree.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
    if (!target) throw new Error("Missing function " + name);
    walk(target);
  }
  // Instrument the checked-in pure function in memory. No source or generated
  // project files are modified and mutants cannot affect the next run.
  const hits = new Set<number>();
  function execute(code: string) {
    const output = ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const context = vm.createContext({ exports: {}, mark: (id: number, value: unknown) => {
      hits.add(id * 2 + Number(Boolean(value)));
      return value;
    }, verify: mastery ? masteryTests : retentionTests });
    return vm.runInContext(output + "\nverify(exports." + entry + ")", context, { timeout: 1500 }) === true;
  }
  let instrumented = source;
  for (const [i, branch] of [...branches.entries()].reverse()) {
    instrumented = instrumented.slice(0, branch.getStart(tree)) + "mark(" + i + ", " + branch.getText(tree) + ")" + instrumented.slice(branch.end);
  }
  if (!branches.length || !mutations.length || !execute(instrumented)) throw new Error(entry + " control tests failed");
  const survivors = mutations.filter(m => {
    try { return execute(source.slice(0, m.start) + m.text + source.slice(m.end)); }
    catch { return false; }
  });
  return { coverage: hits.size / (branches.length * 2), score: 1 - survivors.length / mutations.length,
    count: mutations.length, branches: branches.length * 2, survivors };
}

export const mutationSuite: EvalSuite = {
  id: "critical-mutation", name: "Retention and mastery branches and mutants", pillar: "engineering", minTier: "quick",
  description: "Test delayed retention and mastery transitions against in-memory AST mutations.",
  async run(ctx) {
    const e = new Evidence(this);
    for (const [area, file] of [["retention", "lib/learning/retention.ts"], ["mastery", "features/concepts/learner-model.ts"]]) {
      const result = measureLogic(fs.readFileSync(path.join(ctx.rootDir, "src", file), "utf8"), area === "mastery");
      const prefix = "eng." + area;
      e.target(prefix + ".branch_coverage", result.coverage, .9);
      e.target(prefix + ".mutation_score", result.score, .8);
      e.metric(prefix + ".mutants", result.count, "mutants");
      e.metric(prefix + ".branch_outcomes", result.branches, "outcomes");
      e.details[area] = { survivors: result.survivors };
    }
    return e.finish();
  },
};

export const stabilitySuite: EvalSuite = {
  id: "repeated-tests", name: "Repeated critical Vitest tests", pillar: "engineering", minTier: "nightly",
  description: "Repeat critical tests three times and compare outcomes by test identity.",
  async run(ctx) {
    const e = new Evidence(this);
    return isolated(async dir => {
      const results = new Map<string, string[]>();
      for (let i = 0; i < 3; i++) {
        const file = path.join(dir, "repeat" + i + ".json");
        const res = await execCommand(process.execPath, [nodeBinScript(ctx.rootDir, "vitest/vitest.mjs"), "run",
          "tests/eval-system.test.ts", "tests/learner-model.test.ts", "tests/sovereignty.test.ts",
          "tests/settings-backup.test.ts", "--reporter=json", "--outputFile=" + file],
          { cwd: ctx.rootDir, timeoutMs: 180000 });

        const report = JSON.parse(fs.readFileSync(file, "utf8"));
        const failed = [];
        for (const suite of report.testResults) for (const t of suite.assertionResults) {
          if (t.status !== "passed") failed.push(path.basename(suite.name) + " " + t.fullName);
          const key = suite.name + t.fullName;
          results.set(key, [...(results.get(key) ?? []), t.status]);
        }
        e.check("eng.repeat_" + i, res.exitCode === 0 && !failed.length, failed.slice(0, 4).join(", "));
      }
      const tests = [...results.values()];
      e.check("eng.repeat_coverage", tests.length > 0 && tests.every(t => t.length === 3));
      if (tests.length) {
        const flaky = tests.filter(t => new Set(t).size > 1).length / tests.length;
        e.metric("eng.flaky_rate", flaky, "ratio", "lower").target = "< 0.01";
        e.check("eng.flaky_rate", flaky < .01);
      }
      return e.finish();
    });
  },
};
