import { createId } from "@/lib/utils";

export interface SteeringEntry {
  id: string;
  text: string;
  createdAt: number;
}

export type SteerableRunPhase = "steerable" | "final";

interface ActiveSteerableRun {
  runId: string;
  sessionId?: string;
  phase: SteerableRunPhase;
  pending: SteeringEntry[];
  applied: SteeringEntry[];
  registeredAt: number;
}

interface SteeringRegistryState {
  byRunId: Map<string, ActiveSteerableRun>;
  bySessionId: Map<string, Set<string>>;
}

declare global {
  var __pwRunSteeringRegistry: SteeringRegistryState | undefined;
}

const MAX_PENDING_STEERING = 6;

function getRegistry(): SteeringRegistryState {
  return (globalThis.__pwRunSteeringRegistry ??= {
    byRunId: new Map(),
    bySessionId: new Map(),
  });
}

export function registerSteerableRun(args: {
  runId: string;
  sessionId?: string;
  steerable: boolean;
}): void {
  const reg = getRegistry();
  const entry: ActiveSteerableRun = {
    runId: args.runId,
    sessionId: args.sessionId,
    phase: args.steerable ? "steerable" : "final",
    pending: [],
    applied: [],
    registeredAt: Date.now(),
  };
  reg.byRunId.set(args.runId, entry);
  if (args.sessionId) {
    let set = reg.bySessionId.get(args.sessionId);
    if (!set) {
      set = new Set();
      reg.bySessionId.set(args.sessionId, set);
    }
    set.add(args.runId);
  }
}

export function setSteerableRunPhase(
  runId: string | undefined,
  phase: SteerableRunPhase
): void {
  if (!runId) return;
  const run = getRegistry().byRunId.get(runId);
  if (run) {
    run.phase = phase;
  }
}

export function unregisterSteerableRun(runId: string | undefined): void {
  if (!runId) return;
  const reg = getRegistry();
  const run = reg.byRunId.get(runId);
  if (!run) return;
  reg.byRunId.delete(runId);
  if (run.sessionId) {
    const set = reg.bySessionId.get(run.sessionId);
    if (set) {
      set.delete(runId);
      if (set.size === 0) reg.bySessionId.delete(run.sessionId);
    }
  }
}

function findTargetRun(
  runId?: string,
  sessionId?: string
): ActiveSteerableRun | undefined {
  const reg = getRegistry();
  if (runId && runId !== "active") {
    const run = reg.byRunId.get(runId);
    return sessionId && run?.sessionId !== sessionId ? undefined : run;
  }
  if (!sessionId) return undefined;
  const runIds = reg.bySessionId.get(sessionId);
  if (!runIds || runIds.size === 0) return undefined;
  let latest: ActiveSteerableRun | undefined;
  for (const id of runIds) {
    const candidate = reg.byRunId.get(id);
    if (!candidate) continue;
    if (!latest || candidate.registeredAt >= latest.registeredAt) {
      latest = candidate;
    }
  }
  return latest;
}

export function submitRunSteering(args: {
  runId?: string;
  sessionId?: string;
  text: string;
}):
  | {
      accepted: true;
      mode: "steered";
      runId: string;
      entry: SteeringEntry;
    }
  | {
      accepted: false;
      mode: "queued";
      reason: "no_active_run" | "final_phase" | "queue_full";
    } {
  const clean = args.text.trim();
  if (!clean) {
    return { accepted: false, mode: "queued", reason: "no_active_run" };
  }
  const target = findTargetRun(args.runId, args.sessionId);
  if (!target) {
    return { accepted: false, mode: "queued", reason: "no_active_run" };
  }
  if (target.phase !== "steerable") {
    return { accepted: false, mode: "queued", reason: "final_phase" };
  }
  if (target.pending.length >= MAX_PENDING_STEERING) {
    return { accepted: false, mode: "queued", reason: "queue_full" };
  }
  const entry: SteeringEntry = {
    id: createId("str"),
    text: clean.slice(0, 4000),
    createdAt: Date.now(),
  };
  target.pending.push(entry);
  return {
    accepted: true,
    mode: "steered",
    runId: target.runId,
    entry,
  };
}

export function drainRunSteering(runId: string | undefined): SteeringEntry[] {
  if (!runId) return [];
  const run = getRegistry().byRunId.get(runId);
  if (!run || run.pending.length === 0) return [];
  const drained = run.pending.splice(0, run.pending.length);
  run.applied.push(...drained);
  return drained;
}

export function getAppliedRunSteering(runId: string | undefined): SteeringEntry[] {
  if (!runId) return [];
  const run = getRegistry().byRunId.get(runId);
  return run ? [...run.applied] : [];
}

export function resetSteeringRegistryForTests(): void {
  const reg = getRegistry();
  reg.byRunId.clear();
  reg.bySessionId.clear();
}
