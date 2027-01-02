import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createHarnessLoopController,
  drainRunSteering,
  getAppliedRunSteering,
  registerSteerableRun,
  resetSteeringRegistryForTests,
  setSteerableRunPhase,
  submitRunSteering,
  unregisterSteerableRun,
} from "@/features/chat/server";

afterEach(() => {
  resetSteeringRegistryForTests();
});

describe("Mid-Run Steering & Queue Registry", () => {
  it("never injects a steering message for a different session", () => {
    registerSteerableRun({ runId: "run", sessionId: "original", steerable: true });
    expect(submitRunSteering({ runId: "run", sessionId: "other", text: "private" }).accepted).toBe(false);
    expect(drainRunSteering("run")).toEqual([]);
  });

  it("accepts steering while steerable and drains into prepareStep messages", async () => {
    registerSteerableRun({ runId: "run_1", sessionId: "sess_1", steerable: true });

    const res = submitRunSteering({
      runId: "active",
      sessionId: "sess_1",
      text: "Focus only on section 3",
    });
    expect(res.accepted).toBe(true);
    expect(res.mode).toBe("steered");

    const applied = vi.fn();
    const controller = createHarnessLoopController({
      hasTools: true,
      maxSteps: 6,
      locale: "en",
      runId: "run_1",
      onSteeringApplied: applied,
    });

    const stepResult = await controller.prepareStep({
      stepNumber: 1,
      messages: [{ role: "user", content: "Summarize this chapter" }],
    });

    expect(applied).toHaveBeenCalledTimes(1);
    expect(stepResult?.messages).toHaveLength(2);
    expect(String(stepResult?.messages?.[1]?.content)).toContain("Focus only on section 3");
    // Already drained: subsequent drain is empty
    expect(drainRunSteering("run_1")).toHaveLength(0);
    expect(getAppliedRunSteering("run_1")).toMatchObject([{ text: "Focus only on section 3" }]);
  });

  it("falls back to queued mode when run enters final synthesis phase or is absent", () => {
    registerSteerableRun({ runId: "run_2", sessionId: "sess_2", steerable: true });
    setSteerableRunPhase("run_2", "final");

    const res = submitRunSteering({ runId: "run_2", text: "Add a diagram" });
    expect(res).toEqual({ accepted: false, mode: "queued", reason: "final_phase" });

    unregisterSteerableRun("run_2");
    const resAfter = submitRunSteering({ runId: "run_2", text: "Another question" });
    expect(resAfter).toEqual({ accepted: false, mode: "queued", reason: "no_active_run" });
  });

  it("enforces final phase automatically on the last reserved step", async () => {
    registerSteerableRun({ runId: "run_3", sessionId: "sess_3", steerable: true });
    const controller = createHarnessLoopController({
      hasTools: true,
      maxSteps: 3,
      locale: "vi",
      runId: "run_3",
    });

    const finalStep = await controller.prepareStep({
      stepNumber: 2,
      messages: [{ role: "user", content: "Xin chào" }],
    });
    expect(finalStep?.activeTools).toEqual([]);

    const lateSteer = submitRunSteering({ runId: "run_3", text: "Đổi hướng" });
    expect(lateSteer.accepted).toBe(false);
    expect(lateSteer.mode).toBe("queued");
  });
});
