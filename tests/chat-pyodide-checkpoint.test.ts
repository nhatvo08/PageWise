import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildWorkspacePythonTool,
  clientToolResultSchema,
  completeClientToolCheckpoint,
  getRunCheckpoint,
  saveRunCheckpoint,
  type ChatMessagePart,
} from "@/features/chat/server";

let tmpDir = "";

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-pyodide-ckpt-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PAGEWISE_DATA_DIR;
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe("Pyodide WASM Client-Tool Checkpoint Round-Trip", () => {
  it("dispatches run_workspace_python request and completes checkpoint with stdout, chart image, and output file", async () => {
    const db = getDb();
    const now = Date.now();

    db.insert(schema.chatSessions)
      .values({
        id: "sess_py_1",
        kind: "standalone",
        title: "Python Analysis",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const initialParts: ChatMessagePart[] = [
      {
        type: "code-execution",
        id: "tc_py_1",
        language: "python",
        code: "print(2 + 2)",
        outcome: "running",
        runId: "run_py_1",
        toolCallId: "tc_py_1",
        clientToolPending: true,
      },
    ];

    db.insert(schema.chatMessages)
      .values({
        id: "msg_py_1",
        sessionId: "sess_py_1",
        role: "assistant",
        content: "Running Python...",
        partsJson: JSON.stringify(initialParts),
        createdAt: now,
      })
      .run();

    const pyTools = buildWorkspacePythonTool({
      sessionId: "sess_py_1",
      locale: "en",
    });
    const execTool = pyTools.run_workspace_python as unknown as {
      execute: (input: { code: string }) => Promise<{
        ok: boolean;
        awaitingClientExecution: boolean;
        __pwClientToolRequest: { toolName: string; code: string };
      }>;
    };
    const dispatch = await execTool.execute({ code: "print(2 + 2)" });
    expect(dispatch.ok).toBe(true);
    expect(dispatch.awaitingClientExecution).toBe(true);
    expect(dispatch.__pwClientToolRequest.toolName).toBe("run_workspace_python");

    saveRunCheckpoint({
      id: "run_py_1",
      sessionId: "sess_py_1",
      surface: "standalone",
      assistantMessageId: "msg_py_1",
      status: "awaiting_client_tool",
      stepIndex: 1,
      checkpointPayload: {
        toolCallId: "tc_py_1",
        toolName: "run_workspace_python",
        code: "print(2 + 2)",
      },
    });

    const payload = clientToolResultSchema.parse({
      toolCallId: "tc_py_1",
      stdout: "4\n",
      stderr: "",
      outcome: "ok",
      images: [
        {
          name: "chart_1.png",
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
        },
      ],
      outputFiles: [
        {
          fileName: "summary.csv",
          base64: Buffer.from("a,b\n1,2\n", "utf8").toString("base64"),
        },
      ],
    });

    const completed = completeClientToolCheckpoint({
      runId: "run_py_1",
      result: payload,
    });

    expect(completed?.ok).toBe(true);
    expect(completed?.part.outcome).toBe("ok");
    expect(completed?.part.stdout).toBe("4\n");
    expect(completed?.part.clientToolPending).toBe(false);
    expect(completed?.part.images).toHaveLength(1);
    expect(completed?.generatedFiles).toHaveLength(1);
    expect(completed?.generatedFiles[0].fileName).toBe("summary.csv");

    const ckptAfter = getRunCheckpoint("run_py_1");
    expect(ckptAfter?.status).toBe("completed");

    const updatedMsg = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.id, "msg_py_1"))
      .get();
    const parts = JSON.parse(updatedMsg?.partsJson || "[]") as ChatMessagePart[];
    const execPart = parts.find((p) => p.type === "code-execution");
    expect(execPart && execPart.type === "code-execution" && execPart.stdout).toBe("4\n");
    expect(parts.some((p) => p.type === "generated-file")).toBe(true);
  });
});
