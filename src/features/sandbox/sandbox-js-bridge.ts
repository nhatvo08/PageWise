import fs from "fs";
import path from "path";
import {
  GENERATED_FORMAT_MIME,
  getChatGeneratedDir,
} from "@/lib/chat-files/resolvers";
import type { SandboxWorkspaceBridge } from "@/lib/ai/fallback-tools";
import { createId } from "@/lib/utils";
import {
  listSandboxFiles,
  readSandboxFileText,
  writeSandboxFileText,
  type SandboxScope,
} from "./workspace-fs-service";

const MAX_SANDBOX_OUTPUT_FILES = 8;

export interface SandboxGeneratedFilePart {
  type: "generated-file";
  id: string;
  fileName: string;
  storedFileName: string;
  mediaType: string;
  size: number;
  url: string;
  previewContent?: string;
  language?: string;
}

function saveSandboxDownloadFile(
  fileName: string,
  content: string
): SandboxGeneratedFilePart {
  const buf = Buffer.from(content, "utf8");
  const cleanFileName = path
    .basename(fileName || "output.txt")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .slice(0, 140);
  const rawExt = path.extname(cleanFileName).replace(/^\./, "").toLowerCase();
  const fmt = GENERATED_FORMAT_MIME[rawExt] ?? {
    ext: rawExt && /^[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : "txt",
    mediaType: "text/plain; charset=utf-8",
  };
  const id = createId("gen");
  const storedFileName = `${id}.${fmt.ext}`;
  fs.writeFileSync(path.join(getChatGeneratedDir(), storedFileName), buf);
  return {
    type: "generated-file",
    id,
    fileName: cleanFileName,
    storedFileName,
    mediaType: fmt.mediaType,
    size: buf.length,
    url: `/api/chat/generated-files/${storedFileName}?downloadName=${encodeURIComponent(cleanFileName)}`,
    previewContent: content.length <= 300_000 ? content : undefined,
    language: fmt.language,
  };
}

export function buildUnifiedJsBridge(scope: SandboxScope): {
  bridge: SandboxWorkspaceBridge;
  writtenFiles: Array<{
    relativePath: string;
    fileName: string;
    url: string;
    size: number;
  }>;
  generatedFiles: SandboxGeneratedFilePart[];
} {
  const writtenFiles: Array<{
    relativePath: string;
    fileName: string;
    url: string;
    size: number;
  }> = [];
  const generatedFiles: SandboxGeneratedFilePart[] = [];

  const bridge: SandboxWorkspaceBridge = {
    list: () => listSandboxFiles(scope).map((f) => f.relativePath),
    readText: (targetPath: string) => readSandboxFileText(scope, targetPath).content,
    writeFile: (relativePath: string, content: string) => {
      if (writtenFiles.length >= MAX_SANDBOX_OUTPUT_FILES) {
        throw new Error(`Exceeded max ${MAX_SANDBOX_OUTPUT_FILES} output files per run.`);
      }
      const written = writeSandboxFileText({ scope, relativePath, content });
      const info = {
        relativePath: written.relativePath,
        fileName: written.originalName,
        url: written.url,
        size: written.size,
      };
      writtenFiles.push(info);
      return { relativePath: info.relativePath, url: info.url, size: info.size };
    },
    writeOutput: (fileName: string, content: string) => {
      if (writtenFiles.length >= MAX_SANDBOX_OUTPUT_FILES) {
        throw new Error(`Exceeded max ${MAX_SANDBOX_OUTPUT_FILES} output files per run.`);
      }
      const cleanName = path.posix.basename(fileName.replace(/\\/g, "/") || "output.txt");
      const written = writeSandboxFileText({
        scope,
        relativePath: `output/${cleanName}`,
        content,
      });
      const genPart = saveSandboxDownloadFile(cleanName, content);
      generatedFiles.push(genPart);
      const info = {
        relativePath: written.relativePath,
        fileName: genPart.fileName,
        url: genPart.url,
        size: genPart.size,
      };
      writtenFiles.push(info);
      return { fileName: genPart.fileName, url: genPart.url, size: genPart.size };
    },
  };

  return { bridge, writtenFiles, generatedFiles };
}
