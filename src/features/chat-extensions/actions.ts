import type { Collection, Spec, Tier } from "./schemas";

export const kinds = {
  tools: "upsert_custom_tool", commands: "upsert_command", skills: "upsert_skill",
  hooks: "upsert_hook", plugins: "upsert_plugin_bundle",
} as const;
export interface TestReport {
  ok: boolean;
  logs: string[];
  output: unknown;
  durationMs: number;
  validationErrors: string[];
}
export type ExtensionAction = {
  kind: typeof kinds[Collection] | "execute_cli_tool";
  tier: Tier;
  spec: Spec;
  previous?: Spec;
  test?: TestReport;
  argv?: string[];
  args?: Record<string,unknown>;
};
export function isExtensionAction(data: { kind: string }): data is ExtensionAction {
  return data.kind === "execute_cli_tool" || Object.values(kinds).some(k => k === data.kind);
}
