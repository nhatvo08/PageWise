import type {
  DataFramePreviewPayload,
  KernelStatsSnapshot,
  KernelVariableInfo,
  PythonDebugPausedState,
  PythonLspCompletionItem,
  PythonLspDiagnostic,
  PythonLspHoverResult,
} from "./ide-schemas";
import type { SandboxImageOutput } from "./schemas";

export type DaemonRequest =
  | {
      id: string;
      cmd: "exec";
      code: string;
      entryFile?: string;
      mode?: "warm" | "cell" | "debug";
      breakpoints?: Record<string, number[]>;
    }
  | { id: string; cmd: "stdin_reply"; value: string }
  | { id: string; cmd: "interrupt" }
  | { id: string; cmd: "reset" }
  | { id: string; cmd: "inspect_vars" }
  | {
      id: string;
      cmd: "inspect_dataframe";
      name: string;
      offset: number;
      limit: number;
      sortCol?: string;
      sortDir?: "asc" | "desc";
      filter?: string;
    }
  | { id: string; cmd: "complete"; code: string; line: number; col: number; filePath?: string }
  | { id: string; cmd: "hover"; code: string; line: number; col: number; filePath?: string }
  | { id: string; cmd: "diagnostics"; code: string; filePath?: string }
  | {
      id: string;
      cmd: "debug_cmd";
      command: "continue" | "next" | "step" | "return" | "stop";
      breakpoints?: Record<string, number[]>;
    }
  | { id: string; cmd: "stats" }
  | { id: string; cmd: "shutdown" };

export type DaemonEvent =
  | { id: string; type: "ready"; pid: number; pythonVersion: string; executable: string }
  | { id: string; type: "stdout"; text: string }
  | { id: string; type: "stderr"; text: string }
  | { id: string; type: "image"; image: SandboxImageOutput }
  | { id: string; type: "rich_html"; html: string; title?: string }
  | { id: string; type: "stdin_request"; prompt: string }
  | { id: string; type: "debug_paused"; state: PythonDebugPausedState }
  | { id: string; type: "debug_resumed" }
  | {
      id: string;
      type: "done";
      outcome: "ok" | "error" | "interrupted";
      durationMs: number;
      rssMb: number;
      executionCount: number;
      error?: string;
    }
  | { id: string; type: "vars"; variables: KernelVariableInfo[] }
  | { id: string; type: "dataframe"; payload: DataFramePreviewPayload | null; error?: string }
  | { id: string; type: "complete"; items: PythonLspCompletionItem[] }
  | { id: string; type: "hover"; result: PythonLspHoverResult }
  | { id: string; type: "diagnostics"; diagnostics: PythonLspDiagnostic[] }
  | { id: string; type: "stats"; stats: KernelStatsSnapshot }
  | { id: string; type: "ack"; ok: boolean; error?: string };
