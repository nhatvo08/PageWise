import type { viHarness } from "../vi/harness";

export const enHarness = {
  harnessControlLabel: "Agent Harness & Workspace Domain Controls",
  harnessTitle: "Agent Harness (100% Workspace)",
  harnessEnableAll: "Enable all (100%)",
  harnessAutonomyHeading: "Autonomy Mode",
  harnessModeGuided: "Guided",
  harnessModeGuidedShort: "Guided",
  harnessModeGuidedDesc: "Auto-runs reads & analysis; asks approval before workspace mutations.",
  harnessModeAuto: "Autonomous",
  harnessModeAutoShort: "Auto",
  harnessModeAutoDesc: "Chains non-destructive workspace actions automatically; still gates deletes & Local OS.",
  harnessContextBudget: "Context",
  harnessOffloaded: "offloaded",
  harnessDomainsHeading: "Workspace Domain Packs",
} as const satisfies Record<keyof typeof viHarness, string>;
