/**
 * Client-safe types, catalogs & parsers for AI Per-Task Routing,
 * Fallback Chain, Diagnostics & Experimental Feature Flags.
 */

export type AiTaskId =
  | "readerChat"
  | "standaloneChat"
  | "quickAi"
  | "summary"
  | "flashcards"
  | "quiz"
  | "mindmap"
  | "studioAudio"
  | "noteAi"
  | "ocr"
  | "rerank"
  | "queryRewrite";

export type AiCoreRole = "chat" | "fast" | "vision";

export interface AiTaskDescriptor {
  readonly id: AiTaskId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly defaultRole: AiCoreRole;
}

export const AI_TASK_CATALOG: readonly AiTaskDescriptor[] = [
  {
    id: "readerChat",
    labelVi: "Chat trong trình đọc",
    labelEn: "Reader Chat",
    descVi: "Hỏi đáp trực tiếp trên tài liệu PDF/MD/EPUB/PPTX.",
    descEn: "Grounded Q&A inside the document reader.",
    defaultRole: "chat",
  },
  {
    id: "standaloneChat",
    labelVi: "AI Chat Studio (/chat)",
    labelEn: "Standalone Chat (/chat)",
    descVi: "Phiên hội thoại độc lập, Artifacts và Workspace Tools.",
    descEn: "Standalone conversations, Artifacts, and Workspace Tools.",
    defaultRole: "chat",
  },
  {
    id: "quickAi",
    labelVi: "AI Bôi đen (Quick AI)",
    labelEn: "Selection Quick AI",
    descVi: "Giải thích, dịch, tóm tắt nhanh khi chọn văn bản.",
    descEn: "Fast explain, translate, and summarize popovers.",
    defaultRole: "fast",
  },
  {
    id: "summary",
    labelVi: "Tóm tắt tài liệu",
    labelEn: "Document Summary",
    descVi: "Tạo bản tóm tắt theo chương/toàn tài liệu.",
    descEn: "Chapter and full-document summaries.",
    defaultRole: "chat",
  },
  {
    id: "flashcards",
    labelVi: "Tạo Flashcards",
    labelEn: "Flashcard Generation",
    descVi: "Sinh thẻ ghi nhớ FSRS, Cloze và gợi ý ôn tập.",
    descEn: "Generate FSRS flashcards, Cloze cards, and review hints.",
    defaultRole: "chat",
  },
  {
    id: "quiz",
    labelVi: "Tạo Quiz & Đề thi",
    labelEn: "Quiz & Exam Generation",
    descVi: "Sinh câu hỏi trắc nghiệm, tự luận và chấm điểm.",
    descEn: "Generate practice quizzes, mock exams, and grading.",
    defaultRole: "chat",
  },
  {
    id: "mindmap",
    labelVi: "Sơ đồ tư duy (Mindmap)",
    labelEn: "Mindmap Generation",
    descVi: "Sinh cấu trúc sơ đồ tư duy và Mermaid diagram.",
    descEn: "Generate concept mindmaps and Mermaid diagrams.",
    defaultRole: "chat",
  },
  {
    id: "studioAudio",
    labelVi: "Course Studio & Audio",
    labelEn: "Course Studio & Audio",
    descVi: "Sinh tài liệu tổng hợp và kịch bản Audio Overview.",
    descEn: "Generate studio study guides and Audio Overview scripts.",
    defaultRole: "chat",
  },
  {
    id: "noteAi",
    labelVi: "Trợ lý Ghi chú (Note AI)",
    labelEn: "Note AI Assistant",
    descVi: "Viết lại, mở rộng, tổng hợp liên tài liệu và Canvas AI.",
    descEn: "Rewrite, expand, cross-doc synthesis, and Canvas AI.",
    defaultRole: "chat",
  },
  {
    id: "ocr",
    labelVi: "OCR & Vision",
    labelEn: "OCR & Vision",
    descVi: "Đọc ảnh, trích xuất bảng/LaTeX và quét PDF scan.",
    descEn: "Image Q&A, table/LaTeX extraction, and scanned PDF OCR.",
    defaultRole: "vision",
  },
  {
    id: "rerank",
    labelVi: "Xếp hạng lại RAG (Rerank)",
    labelEn: "RAG Reranking",
    descVi: "Sắp xếp lại các đoạn trích dẫn FTS/Vector theo độ liên quan.",
    descEn: "Listwise reranking of hybrid FTS/Vector retrieval candidates.",
    defaultRole: "fast",
  },
  {
    id: "queryRewrite",
    labelVi: "Viết lại truy vấn RAG",
    labelEn: "RAG Query Rewrite",
    descVi: "Chuyển câu hỏi tiếp nối thành truy vấn tìm kiếm độc lập.",
    descEn: "Rewrite follow-up messages into standalone search queries.",
    defaultRole: "fast",
  },
];

export interface AiTaskRoutingEntry {
  providerId?: string;
  model?: string;
  temperature?: number | null;
  maxTokens?: number | null;
}

export type AiTaskRoutingMap = Partial<Record<AiTaskId, AiTaskRoutingEntry>>;

const VALID_TASK_IDS = new Set<string>(AI_TASK_CATALOG.map((t) => t.id));

export function parseAiTaskRouting(raw: string | undefined): AiTaskRoutingMap {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: AiTaskRoutingMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!VALID_TASK_IDS.has(key) || !val || typeof val !== "object") continue;
      const rec = val as Record<string, unknown>;
      const entry: AiTaskRoutingEntry = {};
      if (typeof rec.providerId === "string" && rec.providerId.trim()) {
        entry.providerId = rec.providerId.trim().slice(0, 120);
      }
      if (typeof rec.model === "string" && rec.model.trim()) {
        entry.model = rec.model.trim().slice(0, 200);
      }
      if (rec.temperature !== null && rec.temperature !== undefined && rec.temperature !== "") {
        const temp = Number(rec.temperature);
        if (Number.isFinite(temp)) {
          entry.temperature = Math.min(2, Math.max(0, Math.round(temp * 100) / 100));
        }
      }
      if (rec.maxTokens !== null && rec.maxTokens !== undefined && rec.maxTokens !== "") {
        const tokens = Number(rec.maxTokens);
        if (Number.isFinite(tokens) && tokens >= 128) {
          entry.maxTokens = Math.min(131072, Math.round(tokens));
        }
      }
      if (Object.keys(entry).length > 0) {
        out[key as AiTaskId] = entry;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function parseAiFallbackChain(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim().slice(0, 120);
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      out.push(trimmed);
      if (out.length >= 10) break;
    }
    return out;
  } catch {
    return [];
  }
}

export interface ExperimentalFlagDescriptor {
  readonly id: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly defaultValue: boolean;
}

export const EXPERIMENTAL_FLAG_CATALOG: readonly ExperimentalFlagDescriptor[] = [
  {
    id: "hybridRerankBeta",
    labelVi: "Hybrid Rerank nâng cao (Beta)",
    labelEn: "Enhanced Hybrid Rerank (Beta)",
    descVi: "Áp dụng xếp hạng chéo ưu tiên nguồn đa dạng khi tìm kiếm liên tài liệu.",
    descEn: "Apply diversity-aware cross-ranking on cross-document queries.",
    defaultValue: false,
  },
  {
    id: "multiDocSynthesis",
    labelVi: "Tổng hợp đa tài liệu nâng cao",
    labelEn: "Advanced Multi-Doc Synthesis",
    descVi: "Cho phép gộp ngữ cảnh lớn hơn khi phân tích nhiều tài liệu cùng lúc.",
    descEn: "Allow expanded context budgeting across multiple sources.",
    defaultValue: true,
  },
  {
    id: "strictJsonRepair",
    labelVi: "Sửa JSON tự động chặt chẽ",
    labelEn: "Strict JSON Repair Pipeline",
    descVi: "Tự động thử khôi phục JSON lỗi cú pháp trước khi fallback báo lỗi.",
    descEn: "Attempt structured JSON syntax repair before failing requests.",
    defaultValue: true,
  },
  {
    id: "promptCaching",
    labelVi: "Gợi ý Prompt Caching",
    labelEn: "Prompt Caching Hints",
    descVi: "Gửi gợi ý cache system prompt cho các provider hỗ trợ (Anthropic/Gemini).",
    descEn: "Attach system prompt cache hints on supported providers.",
    defaultValue: false,
  },
];

export type ExperimentalFlagsMap = Record<string, boolean>;

export function getDefaultExperimentalFlags(): ExperimentalFlagsMap {
  const out: ExperimentalFlagsMap = {};
  for (const flag of EXPERIMENTAL_FLAG_CATALOG) {
    out[flag.id] = flag.defaultValue;
  }
  return out;
}

export function parseExperimentalFlags(raw: string | undefined): ExperimentalFlagsMap {
  const defaults = getDefaultExperimentalFlags();
  if (!raw || !raw.trim()) return defaults;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaults;
    const out: ExperimentalFlagsMap = { ...defaults };
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === "boolean") out[key] = val;
    }
    return out;
  } catch {
    return defaults;
  }
}

/** Rough per-1M-token USD pricing table for diagnostics estimation. */
const MODEL_PRICING_PER_1M: ReadonlyArray<{
  match: RegExp;
  input: number;
  output: number;
}> = [
  { match: /gpt-4o-mini|gpt-5-mini|gpt-4\.1-mini/i, input: 0.15, output: 0.6 },
  { match: /gpt-4o|gpt-4\.1|gpt-5(?!-mini)/i, input: 2.5, output: 10.0 },
  { match: /o1-mini|o3-mini|o4-mini/i, input: 1.1, output: 4.4 },
  { match: /gemini-.*flash/i, input: 0.15, output: 0.6 },
  { match: /gemini-.*pro/i, input: 1.25, output: 5.0 },
  { match: /claude-.*haiku/i, input: 0.8, output: 4.0 },
  { match: /claude-.*sonnet/i, input: 3.0, output: 15.0 },
  { match: /claude-.*opus/i, input: 15.0, output: 75.0 },
  { match: /deepseek/i, input: 0.27, output: 1.1 },
];

export function estimateRequestCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number | null {
  if (!model || (inputTokens <= 0 && outputTokens <= 0)) return 0;
  const matched = MODEL_PRICING_PER_1M.find((p) => p.match.test(model));
  if (!matched) return null;
  const cost =
    (Math.max(0, inputTokens) / 1_000_000) * matched.input +
    (Math.max(0, outputTokens) / 1_000_000) * matched.output;
  return Number(cost.toFixed(6));
}

export function redactSecretsInText(input: string, maxLength = 2000): string {
  if (!input) return "";
  const redacted = input
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, "sk-***REDACTED***")
    .replace(/\bAIza[A-Za-z0-9_-]{20,}\b/g, "AIza***REDACTED***")
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]{12,}/gi, "$1***REDACTED***")
    .replace(
      /((?:api[_-]?key|secret|token|password)\s*[:=]\s*["']?)[^\s"',&]{8,}/gi,
      "$1***REDACTED***"
    );
  return redacted.length > maxLength
    ? `${redacted.slice(0, maxLength)}…`
    : redacted;
}
