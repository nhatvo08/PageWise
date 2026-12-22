import { spawn } from "node:child_process";
import { isLocalStdioMcpAllowed } from "@/lib/security/local-tools";
import { getPreferences } from "../service";
import type { CustomToolSpec } from "../schemas";
import { render } from "./template";

export const cliReceipt = Symbol("pending local command");

export function runCli(spec: Extract<CustomToolSpec,{kind:"cli"}>, args: Record<string,unknown>, approved = false) {
  const { command, timeoutMs = 15000 } = spec.config;
  const prefs = getPreferences();
  if (!isLocalStdioMcpAllowed() || !prefs.enableCli || !prefs.commands.includes(command))
    throw new Error("Local command disabled or not allowed");
  const argv = spec.config.args.map(s => render(s, { ...args, args, input: args.input ?? args }));
  if (argv.some(arg => arg.length > 8192 || arg.includes("\0"))) throw new Error("Invalid command argument");
  // Dynamic interpreter flags or source can change the command's meaning. Always review those calls.
  if (!approved && (spec.confirmOnExecute || spec.config.args.some(a => a.includes("{{")))) {
    return { [cliReceipt]: true, __pwActionCard: { kind: "execute_cli_tool" as const, tier: "local_shell" as const,
      spec, args, argv: [command, ...argv] } };
  }
  return new Promise<{stdout: string; stderr: string; exitCode: number}>((resolve,reject) => {
    const { PATH, SystemRoot, TEMP, TMP, LANG } = process.env;
    const child = spawn(command, argv, { shell: false, windowsHide: true, stdio: ["ignore","pipe","pipe"],
      env: { NODE_ENV: process.env.NODE_ENV, PATH, SystemRoot, TEMP, TMP, LANG, GIT_TERMINAL_PROMPT: "0" } });
    let remaining = 65536;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
      child.stdout.destroy();
      child.stderr.destroy();
      reject(new Error("Command timed out"));
    }, timeoutMs);
    const out: Buffer[] = [], err: Buffer[] = [];
    for (const [stream, chunks] of [[child.stdout, out],[child.stderr, err]] as const) {
      stream.on("data", (buf: Buffer) => {
        if (!remaining) return;
        const part = buf.subarray(0, remaining);
        chunks.push(part);
        remaining -= part.length;
      });
    }
    child.once("error", () => { clearTimeout(timer); reject(new Error("Command failed to start")); });
    child.once("close", code => {
      clearTimeout(timer);
      if (timedOut) reject(new Error("Command timed out"));
      else resolve({ stdout: Buffer.concat(out).toString(), stderr: Buffer.concat(err).toString(), exitCode: code ?? -1 });
    });
  });
}
