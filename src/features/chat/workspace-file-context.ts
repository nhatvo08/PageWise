import fs from "fs";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ResolvedAttachmentPart } from "./attachments";
import type { ChatWorkspaceFileItem } from "./workspace-files";
import { getWorkspaceFileRowById, resolveWorkspaceStoredFile } from "@/lib/chat-files/workspace-file-storage";

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildWorkspaceManifestPrompt(
  files: ChatWorkspaceFileItem[],
  locale: "vi" | "en"
): string {
  if (files.length === 0) return "";
  const capped = files.slice(0, 80);
  const lines = capped.map((f) => {
    const metaParts: string[] = [f.kind, formatBytesShort(f.size)];
    if (f.metadata.lineCount) metaParts.push(`${f.metadata.lineCount} lines`);
    if (f.metadata.pageCount) metaParts.push(`${f.metadata.pageCount} pages`);
    if (f.metadata.slideCount) metaParts.push(`${f.metadata.slideCount} slides`);
    if (f.metadata.sheetNames?.length) {
      metaParts.push(`sheets: ${f.metadata.sheetNames.slice(0, 5).join(", ")}`);
    }
    if (f.scope === "project") metaParts.push("project-knowledge");
    return `- ${f.relativePath} (${metaParts.join(" · ")})`;
  });

  if (files.length > capped.length) {
    lines.push(
      locale === "vi"
        ? `- ... và ${files.length - capped.length} tệp khác (dùng list_workspace_files để xem đầy đủ)`
        : `- ... and ${files.length - capped.length} more file(s) (call list_workspace_files to view all)`
    );
  }

  return locale === "vi"
    ? `[WORKSPACE FILES — Tệp & thư mục người dùng đã tải lên (${files.length} tệp)]\n${lines.join("\n")}\n\nQUY TẮC LÀM VIỆC VỚI WORKSPACE FILES:\n- Dùng \`list_workspace_files\`, \`search_workspace_files\`, \`read_workspace_file\`, và \`inspect_spreadsheet\` để đọc/tra cứu nội dung tệp theo nhu cầu thay vì đoán nội dung.\n- Khi trả lời, trích dẫn rõ tên đường dẫn tệp (và số dòng / trang / sheet / slide nếu có).`
    : `[WORKSPACE FILES — User uploaded files & folders (${files.length} files)]\n${lines.join("\n")}\n\nWORKSPACE FILE RULES:\n- Use \`list_workspace_files\`, \`search_workspace_files\`, \`read_workspace_file\`, and \`inspect_spreadsheet\` to inspect file contents on demand instead of guessing.\n- Cite exact file paths (and line/page/sheet/slide numbers where applicable).`;
}

export function buildWorkspaceMediaParts(
  files: ChatWorkspaceFileItem[],
  caps: ModelCapabilities
): ResolvedAttachmentPart[] {
  const parts: ResolvedAttachmentPart[] = [];
  const mediaFiles = files
    .filter((f) => f.kind === "image" || f.kind === "audio")
    .slice(0, 4);

  for (const f of mediaFiles) {
    const row = getWorkspaceFileRowById(f.id);
    if (!row) continue;
    const fullPath = resolveWorkspaceStoredFile(row.storedFileName);
    if (!fullPath) continue;
    if (f.kind === "image" && caps.supportsVision) {
      parts.push({
        type: "image",
        image: fs.readFileSync(fullPath),
        mediaType: f.mediaType,
      });
    } else if (f.kind === "audio" && caps.supportsAudioNative) {
      parts.push({
        type: "file",
        data: fs.readFileSync(fullPath),
        mediaType: f.mediaType,
      });
    }
  }
  return parts;
}
