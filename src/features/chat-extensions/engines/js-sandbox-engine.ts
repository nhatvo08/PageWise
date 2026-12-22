import { executeSandboxedJavaScript, type SandboxWorkspaceBridge } from "@/lib/ai/fallback-tools";
export function runScript(code: string, args: unknown, logs: string[] = [], timeout = 3000, bridge?: SandboxWorkspaceBridge) {
  const source = "JSON.stringify(((args) => {\n" + code + "\n})(JSON.parse(" +
    JSON.stringify(JSON.stringify(args)) + ")) ?? null)";
  const result = executeSandboxedJavaScript(source, timeout, bridge);
  if (result.stdout && result.stdout !== result.returnValue) logs.push(result.stdout);
  if (result.stderr) logs.push(result.stderr);
  if (!result.ok) throw new Error(result.error ?? "Sandbox failed");
  return JSON.parse(result.returnValue ?? "null") as unknown;
}
