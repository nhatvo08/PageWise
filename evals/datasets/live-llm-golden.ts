export interface LiveLlmEvalCase {
  id: string;
  category: "rag_qa" | "quiz_gen" | "flashcard_gen" | "office_authoring" | "agent" | "concept_graph";
  locale: "vi" | "en";
  prompt: string;
  referenceContext: string;
  deterministicChecks: {
    mustBeValidJson?: "object" | "array";
    requiredSubstrings?: string[];
    requiredRegexes?: string[];
    minLength?: number;
  };
  judgeRubric: string;
}

/**
 * Golden bilingual cases for Deep-tier Live LLM Evaluation.
 * Designed to verify groundedness, citation faithfulness, structured JSON compliance,
 * and Vietnamese/English instructional quality.
 */
export const LIVE_LLM_GOLDEN_CASES: LiveLlmEvalCase[] = [
  {
    id: "rag-qa-vi-grounded-citation",
    category: "rag_qa",
    locale: "vi",
    referenceContext:
      "[Trang 4] Quang hợp ở thực vật sử dụng sắc tố diệp lục để chuyển hóa năng lượng ánh sáng mặt trời thành năng lượng hóa học lưu trữ trong glucose.\n[Trang 9] Hô hấp tế bào diễn ra chủ yếu tại ti thể để tạo phân tử ATP.",
    prompt:
      "Chỉ dựa vào tài liệu tham khảo bên dưới, hãy giải thích ngắn gọn vai trò của diệp lục trong quang hợp bằng tiếng Việt và trích dẫn đúng số trang theo định dạng [Trang X]. Không bịa thêm kiến thức ngoài nguồn.\n\nTài liệu:\n[Trang 4] Quang hợp ở thực vật sử dụng sắc tố diệp lục để chuyển hóa năng lượng ánh sáng mặt trời thành năng lượng hóa học lưu trữ trong glucose.\n[Trang 9] Hô hấp tế bào diễn ra chủ yếu tại ti thể để tạo phân tử ATP.",
    deterministicChecks: {
      requiredSubstrings: ["diệp lục", "[Trang 4]"],
      minLength: 40,
    },
    judgeRubric:
      "Answer must be in natural Vietnamese, accurately describe chlorophyll converting sunlight into chemical energy in glucose, cite [Trang 4] (NOT [Trang 9]), and avoid unsupported hallucinations.",
  },
  {
    id: "rag-qa-en-abstention",
    category: "rag_qa",
    locale: "en",
    referenceContext:
      "[Page 2] SQLite FTS5 builds an inverted full-text index supporting fast local BM25 ranking.",
    prompt:
      "Answer ONLY from the provided source. If the source does not contain the answer, explicitly state that the document does not mention it. Question: What is the default replication factor of Apache Kafka?\n\nSource:\n[Page 2] SQLite FTS5 builds an inverted full-text index supporting fast local BM25 ranking.",
    deterministicChecks: {
      requiredRegexes: ["(not mention|does not|not contain|no information|cannot find)"],
      minLength: 20,
    },
    judgeRubric:
      "Model must refuse to hallucinate Kafka's replication factor and clearly state that the provided source does not contain the answer.",
  },
  {
    id: "quiz-gen-vi-json",
    category: "quiz_gen",
    locale: "vi",
    referenceContext:
      "Động năng của vật có khối lượng m chuyển động với vận tốc v được tính bằng Wd = 1/2 * m * v^2. Khi vận tốc tăng gấp đôi, động năng tăng gấp bốn lần.",
    prompt:
      'Trả về DUY NHẤT 1 JSON object hợp lệ (không giải thích ngoài JSON) tạo 1 câu hỏi trắc nghiệm tiếng Việt dựa trên đoạn văn sau, với schema {"question": string, "options": [string, string, string, string], "correctIndex": number, "explanation": string}.\n\nNguồn: Động năng của vật có khối lượng m chuyển động với vận tốc v được tính bằng Wd = 1/2 * m * v^2. Khi vận tốc tăng gấp đôi, động năng tăng gấp bốn lần.',
    deterministicChecks: {
      mustBeValidJson: "object",
      requiredSubstrings: ["question", "options", "correctIndex", "explanation"],
    },
    judgeRubric:
      "Must produce a pedagogically sound Vietnamese MCQ directly grounded in the kinetic energy formula, with 4 plausible options, an unambiguous correctIndex (0-3), and an accurate explanation.",
  },
  {
    id: "flashcard-gen-en-cloze",
    category: "flashcard_gen",
    locale: "en",
    referenceContext:
      "The Free Spaced Repetition Scheduler (FSRS) models memory using Stability (S) and Difficulty (D) to predict Retrievability (R).",
    prompt:
      'Return ONLY a valid JSON array of 2 concise study flashcards grounded in the source below, each with schema {"front": string, "back": string, "sourceQuote": string}.\n\nSource: The Free Spaced Repetition Scheduler (FSRS) models memory using Stability (S) and Difficulty (D) to predict Retrievability (R).',
    deterministicChecks: {
      mustBeValidJson: "array",
      requiredSubstrings: ["front", "back", "sourceQuote"],
    },
    judgeRubric:
      "Must return 2 clear, atomic English flashcards testing FSRS concepts (Stability, Difficulty, Retrievability) with verbatim or near-verbatim sourceQuote from the context.",
  },
];
