import type { ProviderProtocol } from "./types";

export interface CuratedModelItem {
  id: string;
  label: string;
  tags?: Array<"fast" | "vision" | "reasoning" | "flagship" | "local">;
  contextWindow?: number;
}

export interface ProviderPresetItem {
  id: string;
  label: string;
  badge: "cloud" | "gateway" | "local";
  providerType: ProviderProtocol;
  baseUrl: string;
  model: string;
  embeddingModel: string;
  requiresKey: boolean;
  keyPlaceholder: string;
  keyPlaceholderEn?: string;
  keyHelpUrl?: string;
  shortDescVi: string;
  shortDescEn: string;
  recommendedModels: CuratedModelItem[];
  recommendedEmbeddingModels: CuratedModelItem[];
}

export const PROVIDER_PRESETS: readonly ProviderPresetItem[] = [
  {
    id: "google",
    label: "Google Gemini",
    badge: "cloud",
    providerType: "google",
    baseUrl: "",
    model: "gemini-2.5-flash",
    embeddingModel: "gemini-embedding-001",
    requiresKey: true,
    keyPlaceholder: "AIza...",
    keyHelpUrl: "https://aistudio.google.com/apikey",
    shortDescVi: "Nhanh, hỗ trợ Vision/OCR mạnh & ngữ cảnh 1M token",
    shortDescEn: "Fast, strong Vision/OCR & 1M context window",
    recommendedModels: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", tags: ["fast", "vision", "reasoning"], contextWindow: 1000000 },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", tags: ["flagship", "vision", "reasoning"], contextWindow: 1000000 },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite", tags: ["fast", "vision"], contextWindow: 1000000 },
    ],
    recommendedEmbeddingModels: [
      { id: "gemini-embedding-001", label: "Gemini Embedding 001" },
    ],
  },
  {
    id: "openai",
    label: "OpenAI",
    badge: "cloud",
    providerType: "openai",
    baseUrl: "",
    model: "gpt-4.1-mini",
    embeddingModel: "text-embedding-3-small",
    requiresKey: true,
    keyPlaceholder: "sk-proj-...",
    keyHelpUrl: "https://platform.openai.com/api-keys",
    shortDescVi: "GPT-5 / GPT-4.1 / o4-mini ổn định & JSON chuẩn",
    shortDescEn: "GPT-5 / GPT-4.1 / o4-mini with native JSON",
    recommendedModels: [
      { id: "gpt-5-mini", label: "GPT-5 Mini", tags: ["fast", "vision", "reasoning"], contextWindow: 400000 },
      { id: "gpt-5", label: "GPT-5", tags: ["flagship", "vision", "reasoning"], contextWindow: 400000 },
      { id: "gpt-4.1-mini", label: "GPT-4.1 Mini", tags: ["fast", "vision"], contextWindow: 1000000 },
      { id: "gpt-4.1", label: "GPT-4.1", tags: ["flagship", "vision"], contextWindow: 1000000 },
      { id: "gpt-4o-mini", label: "GPT-4o Mini", tags: ["fast", "vision"], contextWindow: 128000 },
      { id: "o4-mini", label: "o4-mini", tags: ["reasoning", "vision"], contextWindow: 200000 },
    ],
    recommendedEmbeddingModels: [
      { id: "text-embedding-3-small", label: "Text Embedding 3 Small" },
      { id: "text-embedding-3-large", label: "Text Embedding 3 Large" },
    ],
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    badge: "cloud",
    providerType: "anthropic",
    baseUrl: "",
    model: "claude-sonnet-4-20250514",
    embeddingModel: "",
    requiresKey: true,
    keyPlaceholder: "sk-ant-...",
    keyHelpUrl: "https://console.anthropic.com/settings/keys",
    shortDescVi: "Diễn đạt sâu, phân tích tài liệu & lập luận xuất sắc",
    shortDescEn: "Deep synthesis, reasoning & nuanced explanations",
    recommendedModels: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4", tags: ["flagship", "vision", "reasoning"], contextWindow: 200000 },
      { id: "claude-opus-4-20250514", label: "Claude Opus 4", tags: ["flagship", "vision", "reasoning"], contextWindow: 200000 },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku", tags: ["fast", "vision"], contextWindow: 200000 },
    ],
    recommendedEmbeddingModels: [],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    badge: "gateway",
    providerType: "openai-compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "google/gemini-2.5-flash",
    embeddingModel: "",
    requiresKey: true,
    keyPlaceholder: "sk-or-v1-...",
    keyHelpUrl: "https://openrouter.ai/keys",
    shortDescVi: "1 API key dùng hàng trăm model (Gemini, Claude, GPT, DeepSeek)",
    shortDescEn: "One API key for hundreds of models across labs",
    recommendedModels: [
      { id: "google/gemini-2.5-flash", label: "Google: Gemini 2.5 Flash", tags: ["fast", "vision"] },
      { id: "anthropic/claude-sonnet-4", label: "Anthropic: Claude Sonnet 4", tags: ["flagship", "vision"] },
      { id: "openai/gpt-4.1-mini", label: "OpenAI: GPT-4.1 Mini", tags: ["fast", "vision"] },
      { id: "deepseek/deepseek-r1", label: "DeepSeek: R1", tags: ["reasoning"] },
    ],
    recommendedEmbeddingModels: [
      { id: "openai/text-embedding-3-small", label: "OpenAI: Text Embedding 3 Small" },
    ],
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    badge: "cloud",
    providerType: "openai-compatible",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    embeddingModel: "",
    requiresKey: true,
    keyPlaceholder: "sk-...",
    keyHelpUrl: "https://platform.deepseek.com/api_keys",
    shortDescVi: "Chi phí tối ưu, mạnh về lập luận & toán/code",
    shortDescEn: "Cost-effective, strong math, code & reasoning",
    recommendedModels: [
      { id: "deepseek-chat", label: "DeepSeek Chat (V3)", tags: ["fast"], contextWindow: 64000 },
      { id: "deepseek-reasoner", label: "DeepSeek Reasoner (R1)", tags: ["reasoning"], contextWindow: 64000 },
    ],
    recommendedEmbeddingModels: [],
  },
  {
    id: "groq",
    label: "Groq",
    badge: "cloud",
    providerType: "openai-compatible",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    embeddingModel: "",
    requiresKey: true,
    keyPlaceholder: "gsk_...",
    keyHelpUrl: "https://console.groq.com/keys",
    shortDescVi: "Tốc độ siêu nhanh — lý tưởng làm Fast AI",
    shortDescEn: "Ultra-low latency — great for Fast AI tasks",
    recommendedModels: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B", tags: ["fast"], contextWindow: 128000 },
      { id: "qwen-qwq-32b", label: "Qwen QwQ 32B", tags: ["fast", "reasoning"], contextWindow: 128000 },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", tags: ["fast"], contextWindow: 128000 },
    ],
    recommendedEmbeddingModels: [],
  },
  {
    id: "xai",
    label: "xAI Grok",
    badge: "cloud",
    providerType: "openai-compatible",
    baseUrl: "https://api.x.ai/v1",
    model: "grok-3-mini",
    embeddingModel: "",
    requiresKey: true,
    keyPlaceholder: "xai-...",
    keyHelpUrl: "https://console.x.ai",
    shortDescVi: "Grok 3 & Grok 3 Mini tương thích chuẩn OpenAI",
    shortDescEn: "Grok 3 & Grok 3 Mini via OpenAI-compatible API",
    recommendedModels: [
      { id: "grok-3-mini", label: "Grok 3 Mini", tags: ["fast", "reasoning"], contextWindow: 131072 },
      { id: "grok-3", label: "Grok 3", tags: ["flagship"], contextWindow: 131072 },
    ],
    recommendedEmbeddingModels: [],
  },
  {
    id: "ollama",
    label: "Ollama (Local)",
    badge: "local",
    providerType: "openai-compatible",
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:7b",
    embeddingModel: "nomic-embed-text",
    requiresKey: false,
    keyPlaceholder: "Không cần API key (local)",
    keyPlaceholderEn: "No API key required (local)",
    shortDescVi: "Chạy ngoại tuyến 100% riêng tư trên máy của bạn",
    shortDescEn: "100% private offline models on your machine",
    recommendedModels: [
      { id: "qwen3:8b", label: "Qwen 3 8B", tags: ["local", "reasoning"], contextWindow: 32768 },
      { id: "qwen2.5:7b", label: "Qwen 2.5 7B", tags: ["local", "fast"], contextWindow: 32768 },
      { id: "gemma3:12b", label: "Gemma 3 12B", tags: ["local", "vision"], contextWindow: 128000 },
      { id: "llama3.2-vision", label: "Llama 3.2 Vision", tags: ["local", "vision"], contextWindow: 128000 },
    ],
    recommendedEmbeddingModels: [
      { id: "nomic-embed-text", label: "Nomic Embed Text" },
      { id: "bge-m3", label: "BGE-M3 (Multilingual)" },
    ],
  },
  {
    id: "lmstudio",
    label: "LM Studio (Local)",
    badge: "local",
    providerType: "openai-compatible",
    baseUrl: "http://localhost:1234/v1",
    model: "local-model",
    embeddingModel: "",
    requiresKey: false,
    keyPlaceholder: "lm-studio (tùy chọn)",
    keyPlaceholderEn: "lm-studio (optional)",
    shortDescVi: "Server cục bộ LM Studio trên cổng 1234",
    shortDescEn: "LM Studio local OpenAI server on port 1234",
    recommendedModels: [
      { id: "local-model", label: "Active Loaded Model", tags: ["local"] },
    ],
    recommendedEmbeddingModels: [],
  },
  {
    id: "custom",
    label: "Custom OpenAI-Compatible",
    badge: "gateway",
    providerType: "openai-compatible",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    embeddingModel: "",
    requiresKey: true,
    keyPlaceholder: "sk-...",
    shortDescVi: "Proxy nội bộ, LiteLLM, vLLM, Azure hoặc endpoint tự chọn",
    shortDescEn: "Self-hosted proxy, LiteLLM, vLLM or custom gateway",
    recommendedModels: [
      { id: "gpt-4o-mini", label: "gpt-4o-mini" },
    ],
    recommendedEmbeddingModels: [
      { id: "text-embedding-3-small", label: "text-embedding-3-small" },
    ],
  },
] as const;

export function findMatchingPreset(
  providerType: ProviderProtocol,
  baseUrl: string
): ProviderPresetItem | undefined {
  const cleanUrl = baseUrl.trim().toLowerCase().replace(/\/+$/, "");
  if (cleanUrl) {
    const byUrl = PROVIDER_PRESETS.find(
      (p) =>
        p.baseUrl &&
        cleanUrl.includes(
          p.baseUrl
            .toLowerCase()
            .replace(/^https?:\/\//, "")
            .replace(/\/v1$/, "")
        )
    );
    if (byUrl) return byUrl;
  }
  return PROVIDER_PRESETS.find(
    (p) => p.providerType === providerType && (!p.baseUrl || p.id === "custom")
  );
}

export const SAMPLING_PRESETS = [
  {
    id: "precise",
    labelVi: "Chính xác / Học thuật",
    labelEn: "Precise / Academic",
    descVi: "Ít suy diễn, bám sát tài liệu & công thức",
    descEn: "Low variance, strictly grounded in source",
    temperature: 0.2,
    topP: 0.9,
    frequencyPenalty: 0,
    presencePenalty: 0,
  },
  {
    id: "balanced",
    labelVi: "Cân bằng (Mặc định)",
    labelEn: "Balanced (Default)",
    descVi: "Tự nhiên, rõ ràng và có ví dụ minh họa tốt",
    descEn: "Clear, natural explanations with good examples",
    temperature: 0.45,
    topP: 0.95,
    frequencyPenalty: null,
    presencePenalty: null,
  },
  {
    id: "creative",
    labelVi: "Sáng tạo / Brainstorm",
    labelEn: "Creative / Brainstorm",
    descVi: "Đa dạng góc nhìn, liên hệ mở rộng & gợi ý mới",
    descEn: "More varied analogies & exploratory ideas",
    temperature: 0.85,
    topP: 0.98,
    frequencyPenalty: 0.15,
    presencePenalty: 0.15,
  },
] as const;

export const FSRS_PRESETS = [
  {
    id: "light",
    labelVi: "Nhẹ nhàng",
    labelEn: "Light",
    descVi: "10 thẻ mới · 80 thẻ ôn/ngày",
    descEn: "10 new · 80 reviews/day",
    dailyNewLimit: 10,
    dailyReviewLimit: 80,
    leechThreshold: 6,
    burySiblings: true,
    dailyGoalMinutes: 20,
  },
  {
    id: "standard",
    labelVi: "Tiêu chuẩn",
    labelEn: "Standard",
    descVi: "20 thẻ mới · 150 thẻ ôn/ngày",
    descEn: "20 new · 150 reviews/day",
    dailyNewLimit: 20,
    dailyReviewLimit: 150,
    leechThreshold: 5,
    burySiblings: true,
    dailyGoalMinutes: 30,
  },
  {
    id: "intensive",
    labelVi: "Ôn thi tăng tốc",
    labelEn: "Exam Sprint",
    descVi: "40 thẻ mới · 300 thẻ ôn/ngày",
    descEn: "40 new · 300 reviews/day",
    dailyNewLimit: 40,
    dailyReviewLimit: 300,
    leechThreshold: 4,
    burySiblings: false,
    dailyGoalMinutes: 60,
  },
] as const;

export const LEARNER_INSTRUCTION_CHIPS = [
  {
    id: "feynman",
    labelVi: "Giải thích kiểu Feynman",
    labelEn: "Feynman intuition",
    textVi:
      "Giải thích khái niệm phức tạp bằng ngôn ngữ trực quan dễ hiểu trước, sau đó mới đi vào định nghĩa hình thức.",
    textEn:
      "Explain complex ideas using simple, intuitive analogies first before giving formal definitions.",
  },
  {
    id: "exam",
    labelVi: "Tập trung ôn thi & bẫy hay sai",
    labelEn: "Exam focus & pitfalls",
    textVi:
      "Luôn chỉ rõ các lỗi hiểu nhầm phổ biến, điểm dễ mất điểm khi đi thi và kèm 1 câu hỏi tự kiểm tra ngắn.",
    textEn:
      "Highlight common misconceptions, exam traps, and end with one quick self-check question.",
  },
  {
    id: "code",
    labelVi: "Kèm ví dụ code / bài tập cụ thể",
    labelEn: "Concrete code/worked examples",
    textVi:
      "Mỗi khái niệm quan trọng hãy minh họa bằng một ví dụ cụ thể hoặc đoạn code ngắn dễ chạy thử.",
    textEn:
      "Illustrate each key concept with a concrete worked example or short runnable code snippet.",
  },
  {
    id: "summary",
    labelVi: "Cấu trúc theo ý chính & bảng so sánh",
    labelEn: "Structured bullets & tables",
    textVi:
      "Trình bày có cấu trúc rõ ràng bằng gạch đầu dòng ngắn gọn và dùng bảng so sánh khi phân biệt từ 2 khái niệm trở lên.",
    textEn:
      "Structure responses with crisp bullet points and use comparison tables when contrasting two or more concepts.",
  },
] as const;

export const MAX_TOKEN_QUICK_VALUES = [
  1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576, 2000000,
] as const;
export const CONTEXT_WINDOW_QUICK_VALUES = [
  { label: "Auto", value: null },
  { label: "32K", value: 32768 },
  { label: "128K", value: 128000 },
  { label: "200K", value: 200000 },
  { label: "1M", value: 1000000 },
] as const;
