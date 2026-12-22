import path from "path";

export type WorkspaceFileKind =
  | "image"
  | "pdf"
  | "audio"
  | "spreadsheet"
  | "presentation"
  | "ebook"
  | "document"
  | "code"
  | "data";

export interface WorkspaceFileMetadata {
  language?: string;
  lineCount?: number;
  pageCount?: number;
  slideCount?: number;
  sheetNames?: string[];
  rowCount?: number;
  charCount?: number;
}

export interface ClassifiedWorkspaceFile {
  ext: string; // without leading dot
  mediaType: string;
  kind: WorkspaceFileKind;
  language?: string;
}

const IGNORED_SEGMENTS = new Set([
  "node_modules",
  ".git",
  ".svn",
  ".hg",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  "dist",
  "build",
  "out",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
  ".pytest_cache",
  ".mypy_cache",
  "target",
  ".idea",
  ".vscode",
]);

const IGNORED_FILENAMES = new Set([
  ".ds_store",
  "thumbs.db",
  "desktop.ini",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
]);

export function shouldIgnoreWorkspacePath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized) return true;
  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 0) return true;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const lower = seg.toLowerCase();
    if (i < segments.length - 1 && IGNORED_SEGMENTS.has(lower)) return true;
    if (lower === "__macosx") return true;
  }
  const base = segments[segments.length - 1].toLowerCase();
  if (IGNORED_FILENAMES.has(base)) return true;
  return false;
}

const EXT_TABLE: Record<string, ClassifiedWorkspaceFile> = {
  // Images
  ".png": { ext: "png", mediaType: "image/png", kind: "image" },
  ".jpg": { ext: "jpg", mediaType: "image/jpeg", kind: "image" },
  ".jpeg": { ext: "jpg", mediaType: "image/jpeg", kind: "image" },
  ".webp": { ext: "webp", mediaType: "image/webp", kind: "image" },
  ".gif": { ext: "gif", mediaType: "image/gif", kind: "image" },
  // PDF & Audio
  ".pdf": { ext: "pdf", mediaType: "application/pdf", kind: "pdf" },
  ".mp3": { ext: "mp3", mediaType: "audio/mpeg", kind: "audio" },
  ".wav": { ext: "wav", mediaType: "audio/wav", kind: "audio" },
  ".webm": { ext: "webm", mediaType: "audio/webm", kind: "audio" },
  ".ogg": { ext: "ogg", mediaType: "audio/ogg", kind: "audio" },
  // Spreadsheets
  ".xlsx": {
    ext: "xlsx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    kind: "spreadsheet",
  },
  ".csv": { ext: "csv", mediaType: "text/csv", kind: "spreadsheet" },
  ".tsv": { ext: "tsv", mediaType: "text/tab-separated-values", kind: "spreadsheet" },
  // Presentations & Ebooks
  ".pptx": {
    ext: "pptx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    kind: "presentation",
  },
  ".epub": { ext: "epub", mediaType: "application/epub+zip", kind: "ebook" },
  // Documents
  ".docx": {
    ext: "docx",
    mediaType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    kind: "document",
  },
  ".html": { ext: "html", mediaType: "text/html", kind: "document", language: "html" },
  ".htm": { ext: "html", mediaType: "text/html", kind: "document", language: "html" },
  ".md": { ext: "md", mediaType: "text/markdown", kind: "document", language: "markdown" },
  ".markdown": { ext: "md", mediaType: "text/markdown", kind: "document", language: "markdown" },
  ".mdx": { ext: "mdx", mediaType: "text/markdown", kind: "document", language: "mdx" },
  ".txt": { ext: "txt", mediaType: "text/plain", kind: "document" },
  ".rst": { ext: "rst", mediaType: "text/plain", kind: "document" },
  ".tex": { ext: "tex", mediaType: "text/plain", kind: "document", language: "latex" },
  ".log": { ext: "log", mediaType: "text/plain", kind: "document" },
  // Structured data & config
  ".json": { ext: "json", mediaType: "application/json", kind: "data", language: "json" },
  ".jsonl": { ext: "jsonl", mediaType: "application/x-ndjson", kind: "data", language: "json" },
  ".xml": { ext: "xml", mediaType: "application/xml", kind: "data", language: "xml" },
  ".svg": { ext: "svg", mediaType: "image/svg+xml", kind: "data", language: "xml" },
  ".yaml": { ext: "yaml", mediaType: "application/yaml", kind: "data", language: "yaml" },
  ".yml": { ext: "yml", mediaType: "application/yaml", kind: "data", language: "yaml" },
  ".toml": { ext: "toml", mediaType: "application/toml", kind: "data", language: "toml" },
  ".sql": { ext: "sql", mediaType: "application/sql", kind: "data", language: "sql" },
  ".ipynb": { ext: "ipynb", mediaType: "application/x-ipynb+json", kind: "data", language: "python" },
  ".ini": { ext: "ini", mediaType: "text/plain", kind: "data", language: "ini" },
  ".cfg": { ext: "cfg", mediaType: "text/plain", kind: "data" },
  ".env": { ext: "env", mediaType: "text/plain", kind: "data" },
  // Code
  ".ts": { ext: "ts", mediaType: "text/typescript", kind: "code", language: "typescript" },
  ".tsx": { ext: "tsx", mediaType: "text/typescript", kind: "code", language: "tsx" },
  ".js": { ext: "js", mediaType: "text/javascript", kind: "code", language: "javascript" },
  ".jsx": { ext: "jsx", mediaType: "text/javascript", kind: "code", language: "jsx" },
  ".mjs": { ext: "mjs", mediaType: "text/javascript", kind: "code", language: "javascript" },
  ".cjs": { ext: "cjs", mediaType: "text/javascript", kind: "code", language: "javascript" },
  ".py": { ext: "py", mediaType: "text/x-python", kind: "code", language: "python" },
  ".java": { ext: "java", mediaType: "text/x-java", kind: "code", language: "java" },
  ".c": { ext: "c", mediaType: "text/x-c", kind: "code", language: "c" },
  ".h": { ext: "h", mediaType: "text/x-c", kind: "code", language: "c" },
  ".cpp": { ext: "cpp", mediaType: "text/x-c++", kind: "code", language: "cpp" },
  ".cc": { ext: "cc", mediaType: "text/x-c++", kind: "code", language: "cpp" },
  ".hpp": { ext: "hpp", mediaType: "text/x-c++", kind: "code", language: "cpp" },
  ".cs": { ext: "cs", mediaType: "text/x-csharp", kind: "code", language: "csharp" },
  ".go": { ext: "go", mediaType: "text/x-go", kind: "code", language: "go" },
  ".rs": { ext: "rs", mediaType: "text/x-rust", kind: "code", language: "rust" },
  ".php": { ext: "php", mediaType: "text/x-php", kind: "code", language: "php" },
  ".rb": { ext: "rb", mediaType: "text/x-ruby", kind: "code", language: "ruby" },
  ".swift": { ext: "swift", mediaType: "text/x-swift", kind: "code", language: "swift" },
  ".kt": { ext: "kt", mediaType: "text/x-kotlin", kind: "code", language: "kotlin" },
  ".scala": { ext: "scala", mediaType: "text/x-scala", kind: "code", language: "scala" },
  ".css": { ext: "css", mediaType: "text/css", kind: "code", language: "css" },
  ".scss": { ext: "scss", mediaType: "text/x-scss", kind: "code", language: "scss" },
  ".less": { ext: "less", mediaType: "text/x-less", kind: "code", language: "less" },
  ".sh": { ext: "sh", mediaType: "text/x-shellscript", kind: "code", language: "bash" },
  ".bash": { ext: "bash", mediaType: "text/x-shellscript", kind: "code", language: "bash" },
  ".zsh": { ext: "zsh", mediaType: "text/x-shellscript", kind: "code", language: "bash" },
  ".ps1": { ext: "ps1", mediaType: "text/plain", kind: "code", language: "powershell" },
  ".bat": { ext: "bat", mediaType: "text/plain", kind: "code", language: "batch" },
  ".vue": { ext: "vue", mediaType: "text/plain", kind: "code", language: "vue" },
  ".svelte": { ext: "svelte", mediaType: "text/plain", kind: "code", language: "svelte" },
  ".graphql": { ext: "graphql", mediaType: "text/plain", kind: "code", language: "graphql" },
  ".gql": { ext: "gql", mediaType: "text/plain", kind: "code", language: "graphql" },
  ".prisma": { ext: "prisma", mediaType: "text/plain", kind: "code", language: "prisma" },
  ".r": { ext: "r", mediaType: "text/plain", kind: "code", language: "r" },
  ".lua": { ext: "lua", mediaType: "text/plain", kind: "code", language: "lua" },
  ".dart": { ext: "dart", mediaType: "text/plain", kind: "code", language: "dart" },
};

const SPECIAL_BASENAMES: Record<string, ClassifiedWorkspaceFile> = {
  dockerfile: { ext: "dockerfile", mediaType: "text/plain", kind: "code", language: "dockerfile" },
  makefile: { ext: "makefile", mediaType: "text/plain", kind: "code", language: "makefile" },
  readme: { ext: "txt", mediaType: "text/plain", kind: "document" },
  license: { ext: "txt", mediaType: "text/plain", kind: "document" },
  ".gitignore": { ext: "txt", mediaType: "text/plain", kind: "data" },
};

export function isZipFileName(name: string, mimeType?: string): boolean {
  const ext = path.extname(name || "").toLowerCase();
  if (ext === ".zip") return true;
  const mime = (mimeType || "").toLowerCase();
  return mime === "application/zip" || mime === "application/x-zip-compressed";
}

export function classifyWorkspaceFile(
  originalName: string,
  mimeType?: string
): ClassifiedWorkspaceFile | null {
  const base = path.basename(originalName || "").toLowerCase();
  if (SPECIAL_BASENAMES[base]) return SPECIAL_BASENAMES[base];
  const ext = path.extname(base);
  if (ext && EXT_TABLE[ext]) return EXT_TABLE[ext];

  const mime = (mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) {
    if (mime === "image/png") return EXT_TABLE[".png"];
    if (mime === "image/jpeg") return EXT_TABLE[".jpg"];
    if (mime === "image/webp") return EXT_TABLE[".webp"];
    if (mime === "image/gif") return EXT_TABLE[".gif"];
  }
  if (mime === "application/pdf") return EXT_TABLE[".pdf"];
  if (mime.startsWith("text/")) return EXT_TABLE[".txt"];
  if (mime === "application/json") return EXT_TABLE[".json"];
  return null;
}
