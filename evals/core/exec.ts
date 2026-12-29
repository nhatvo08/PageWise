import { spawn } from "node:child_process";
import path from "node:path";

export interface ExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

export interface ExecOptions {
  cwd: string;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  streamOutput?: boolean;
}

/** Limit model credentials and research file paths to the evaluation process. */
export function childEnvironment(extra?: ExecOptions["env"]) {
  const env = { ...process.env, ...extra };
  for (const key of Object.keys(env)) {
    if (/^EVAL_(LLM|JUDGE|HUMAN|STUDY|UX)_/i.test(key)) delete env[key];
  }
  return env;
}

/**
 * Runs a command safely across Windows and POSIX without relying on shell quoting.
 */
export function execCommand(
  command: string,
  args: string[],
  opts: ExecOptions
): Promise<ExecResult> {
  const start = performance.now();
  const isWin = process.platform === "win32";
  const needsCmdWrapper =
    isWin &&
    (command === "npm" ||
      command === "npx" ||
      command.endsWith(".cmd") ||
      command.endsWith(".bat"));

  const spawnCmd = needsCmdWrapper ? process.env.ComSpec || "cmd.exe" : command;
  const spawnArgs = needsCmdWrapper ? ["/d", "/s", "/c", command, ...args] : args;

  return new Promise((resolve) => {
    const env = childEnvironment(opts.env);
    const child = spawn(spawnCmd, spawnArgs, {
      cwd: opts.cwd,
      env,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer =
      opts.timeoutMs && opts.timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            child.kill("SIGTERM");
            setTimeout(() => {
              if (child.exitCode === null) child.kill("SIGKILL");
            }, 3000).unref();
          }, opts.timeoutMs)
        : undefined;

    child.stdout?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stdout += text;
      if (opts.streamOutput) process.stdout.write(text);
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderr += text;
      if (opts.streamOutput) process.stderr.write(text);
    });

    child.on("error", (err) => {
      if (timer) clearTimeout(timer);
      resolve({
        exitCode: 1,
        stdout,
        stderr: stderr + `\n[exec error] ${err.message}`,
        durationMs: Math.round(performance.now() - start),
        timedOut,
      });
    });

    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      resolve({
        exitCode: timedOut ? 124 : (code ?? 1),
        stdout,
        stderr,
        durationMs: Math.round(performance.now() - start),
        timedOut,
      });
    });
  });
}

export function nodeBinScript(rootDir: string, relBinPath: string): string {
  return path.join(rootDir, "node_modules", ...relBinPath.split("/"));
}

export async function getGitInfo(rootDir: string): Promise<{
  commit: string;
  branch: string;
  dirty: boolean;
}> {
  const [commitRes, branchRes, statusRes] = await Promise.all([
    execCommand("git", ["rev-parse", "--short", "HEAD"], {
      cwd: rootDir,
      timeoutMs: 5000,
    }),
    execCommand("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: rootDir,
      timeoutMs: 5000,
    }),
    execCommand("git", ["status", "--porcelain"], {
      cwd: rootDir,
      timeoutMs: 5000,
    }),
  ]);

  return {
    commit: commitRes.exitCode === 0 ? commitRes.stdout.trim() || "unknown" : "unknown",
    branch: branchRes.exitCode === 0 ? branchRes.stdout.trim() || "unknown" : "unknown",
    dirty: statusRes.exitCode === 0 ? statusRes.stdout.trim().length > 0 : false,
  };
}
