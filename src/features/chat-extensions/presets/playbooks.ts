import type { Locale } from "@/lib/i18n/translations";
import { pluginManifestV2 } from "../schemas";

export type StarterPlaybookCategory = "study" | "research" | "work";

export interface StarterPlaybookCard {
  id: string;
  name: string;
  tagline: string;
  category: StarterPlaybookCategory;
  recommendedTier: "fast" | "balanced" | "deep";
  starterPrompt: string;
  commands: string[];
}

interface PlaybookSeed {
  id: string;
  name: [string, string];
  instructions: [string, string];
  commands: Array<[string, [string, string]]>;
}

const PLAYBOOK_SEEDS: readonly PlaybookSeed[] = [
  {
    id: "research-critic",
    name: ["Đọc & phản biện paper", "Research Paper Critic"],
    instructions: [
      "Tách giả thuyết, bằng chứng, phương pháp và hạn chế. Ghi rõ phần thiếu dữ liệu.",
      "Separate hypotheses, evidence, methods and limitations. Identify missing data.",
    ],
    commands: [
      ["critique", ["Phản biện luận điểm chính và dẫn nguồn cho từng nhận xét.", "Critique the central claim and cite each observation."]],
      ["method-check", ["Kiểm tra mẫu, đối chứng, sai lệch và khả năng tái lập.", "Check sampling, controls, bias and reproducibility."]],
    ],
  },
  {
    id: "exam-sprint",
    name: ["Ôn thi tốc chiến", "Exam Sprint"],
    instructions: [
      "Bám sát nguồn học, giải thích bẫy hay gặp và điều kiện áp dụng công thức.",
      "Ground practice in the source. Explain common traps and when formulas apply.",
    ],
    commands: [
      ["exam-drill", ["Ra 5 câu hỏi có phương án gây nhiễu. Đặt đáp án và giải thích ở cuối.", "Create 5 questions with plausible distractors. Put answers and rationale last."]],
      ["cheat-sheet", ["Tóm tắt công thức, đơn vị và ví dụ trong một trang.", "Make a one-page sheet with formulas, units and examples."]],
    ],
  },
  {
    id: "python-data-lab",
    name: ["Phân tích dữ liệu Python", "Python Data Lab"],
    instructions: [
      "Ưu tiên chạy run_workspace_python (Pyodide WASM) với pandas/numpy/matplotlib để kiểm chứng số liệu và vẽ biểu đồ trực quan.",
      "Use run_workspace_python (Pyodide WASM) with pandas/numpy/matplotlib to verify calculations and plot clear charts.",
    ],
    commands: [
      ["py-eda", ["Dùng run_workspace_python khám phá dữ liệu, thống kê mô tả và vẽ biểu đồ phân phối.", "Use run_workspace_python for exploratory data analysis, summary stats, and distribution charts."]],
      ["py-solve", ["Giải bài toán bằng SymPy/NumPy trong run_workspace_python kèm kiểm chứng từng bước.", "Solve and verify step-by-step using SymPy/NumPy inside run_workspace_python."]],
    ],
  },
  {
    id: "office-analyst",
    name: ["Phân tích dữ liệu & báo cáo", "Office Analyst"],
    instructions: [
      "Kiểm tra dữ liệu đầu vào, ghi rõ giả định. Dùng Artifact Studio để xuất DOCX, XLSX hoặc PPTX khi có công cụ.",
      "Check inputs and list assumptions. Use Artifact Studio for DOCX, XLSX or PPTX when available.",
    ],
    commands: [
      ["exec-brief", ["Soạn báo cáo DOCX hoặc slide PPTX gồm quyết định, số liệu, rủi ro và hành động.", "Prepare a DOCX brief or PPTX deck with decisions, metrics, risks and actions."]],
      ["kpi-sheet", ["Lập bảng KPI XLSX với công thức, mục tiêu và chênh lệch.", "Build an XLSX KPI sheet with formulas, targets and variances."]],
    ],
  },
  {
    id: "vault-gardener",
    name: ["Tổng hợp tri thức Vault", "Zettelkasten Gardener"],
    instructions: [
      "Mỗi ghi chú chỉ giữ một ý, gắn nguồn và phân biệt liên kết sẵn có với gợi ý mới.",
      "Keep one idea per note, retain provenance and distinguish existing links from suggestions.",
    ],
    commands: [
      ["atomic-notes", ["Tách thành ghi chú nguyên tử có tiêu đề độc lập và nguồn.", "Split into atomic notes with standalone titles and sources."]],
      ["find-links", ["Đề xuất liên kết [[tiêu đề]] và giải thích quan hệ.", "Suggest [[title]] links and explain each relationship."]],
    ],
  },
  {
    id: "language-immersion",
    name: ["Luyện ngoại ngữ nhập vai", "Language Immersion"],
    instructions: [
      "Dạy ngoại ngữ qua ngữ cảnh thực tế: giải thích sắc thái từ vựng, cấu trúc câu, sửa lỗi tự nhiên theo văn phong bản xứ và đề xuất thẻ FSRS khi người học cần ghi nhớ lâu.",
      "Teach languages in authentic context: explain nuance, collocations, and grammar patterns, give natural native-speaker corrections, and propose FSRS cards when useful.",
    ],
    commands: [
      ["vocab-cards", ["Trích 6–10 từ/cụm từ đắt giá kèm phát âm, sắc thái, ví dụ thực tế và gọi propose_create_flashcards nếu phù hợp.", "Extract 6–10 high-value words or collocations with pronunciation, nuance, natural examples, and call propose_create_flashcards when appropriate."]],
      ["grammar-breakdown", ["Phân tích cấu trúc ngữ pháp, sắc thái thì/thể, cụm cố định và lỗi người học hay mắc kèm câu đối chiếu.", "Break down grammar structures, tense/mood nuances, fixed expressions, and common learner pitfalls with contrasting examples."]],
      ["shadow-practice", ["Tạo đoạn hội thoại hoặc bài luyện nói ngắn theo tình huống kèm đánh dấu ngắt nhịp/trọng âm và sửa lỗi từng lượt.", "Create a realistic dialogue or shadowing drill with phrasing/stress cues and turn-by-turn naturalness feedback."]],
    ],
  },
  {
    id: "product-spec-studio",
    name: ["Xưởng đặc tả Sản phẩm (PRD & ADR)", "Product Spec Studio"],
    instructions: [
      "Thiết kế phối hợp mượt với /grill-me: làm rõ phạm vi, người dùng và ràng buộc trước khi viết tài liệu kỹ thuật/sản phẩm sắc gọn, rõ trade-off và tiêu chí nghiệm thu. Hỗ trợ xuất DOCX/Markdown qua Artifact Studio.",
      "Designed to pair smoothly with /grill-me: clarify scope, target users, and constraints before producing crisp PRDs, ADRs, and test matrices with clear trade-offs and acceptance criteria. Export via Artifact Studio when requested.",
    ],
    commands: [
      ["prd", ["Soạn PRD hoàn chỉnh gồm Bài toán, Mục tiêu/Ngoài phạm vi, User Stories, Edge Cases, Chỉ số thành công và Kế hoạch triển khai.", "Draft a complete PRD covering Problem, Goals/Non-Goals, User Stories, Edge Cases, Success Metrics, and Rollout Plan."]],
      ["adr", ["Soạn Architecture Decision Record (ADR) gồm Bối cảnh, Các phương án so sánh, Quyết định, Hệ quả & Điều kiện đảo ngược.", "Draft an Architecture Decision Record (ADR) covering Context, Considered Options, Decision, Consequences, and Reversal Triggers."]],
      ["test-matrix", ["Lập ma trận kiểm thử chi tiết gồm Happy Paths, Edge/Boundary Cases, Failure/Security Cases và Tiêu chí nghiệm thu.", "Build a detailed test matrix covering Happy Paths, Boundary/Edge Cases, Failure/Security Cases, and Acceptance Criteria."]],
    ],
  },
  {
    id: "literature-review",
    name: ["Tổng quan Tài liệu & Khoảng trống", "Literature Review"],
    instructions: [
      "Tối ưu cho tổng hợp đa paper & Course Chat: đối chiếu phương pháp, dữ liệu, kết quả và mâu thuẫn giữa nhiều nghiên cứu kèm trích dẫn chặt chẽ, làm nổi bật khoảng trống nghiên cứu.",
      "Optimized for multi-paper synthesis and Course Chat: compare methods, datasets, results, and contradictions across studies with rigorous citations and surface concrete research gaps.",
    ],
    commands: [
      ["lit-matrix", ["Lập ma trận tổng hợp đa nghiên cứu (Nguồn | Câu hỏi | Phương pháp & Dữ liệu | Kết quả chính | Hạn chế) kèm trích dẫn.", "Build a cross-study literature matrix (Source | Question | Methods & Data | Key Findings | Limitations) with citations."]],
      ["research-gaps", ["Phân tích điểm đồng thuận, mâu thuẫn, giả định chưa kiểm chứng và đề xuất 3–5 khoảng trống/câu hỏi nghiên cứu tiếp theo.", "Synthesize consensus, contradictions, untested assumptions, and propose 3–5 concrete next research gaps or questions."]],
    ],
  },
];

export function playbooks(locale: Locale) {
  const idx = locale === "vi" ? 0 : 1;
  return PLAYBOOK_SEEDS.map((seed) => {
    const name = seed.name[idx];
    const instructionsMarkdown = seed.instructions[idx];
    return pluginManifestV2.parse({
      id: seed.id,
      name,
      schemaVersion: 2,
      version: "1.0.0",
      description: instructionsMarkdown,
      skills: [{ slug: seed.id, name, instructionsMarkdown }],
      commands: seed.commands.map(([slug, promptPair]) => {
        const prompt = promptPair[idx];
        return {
          slug,
          name: "/" + slug,
          description: prompt,
          skillSlug: seed.id,
          promptTemplate: prompt + "\n{{input}}",
          argsSchema: { properties: { input: { type: "string" } } },
        };
      }),
    });
  });
}

export function listStarterPlaybookCards(locale: Locale): StarterPlaybookCard[] {
  const isVi = locale === "vi";
  return [
    {
      id: "exam-sprint",
      name: isVi ? "Ôn thi tốc chiến" : "Exam Sprint",
      tagline: isVi
        ? "Luyện đề có bẫy + bảng công thức 1 trang"
        : "Trap-aware drills + one-page cheat sheets",
      category: "study",
      recommendedTier: "balanced",
      starterPrompt: isVi
        ? "/exam-drill Hãy giúp tôi ôn tập trọng tâm các khái niệm dễ nhầm nhất."
        : "/exam-drill Help me drill the highest-yield, most confusable concepts.",
      commands: ["/exam-drill", "/cheat-sheet"],
    },
    {
      id: "language-immersion",
      name: isVi ? "Luyện ngoại ngữ nhập vai" : "Language Immersion",
      tagline: isVi
        ? "Từ vựng theo ngữ cảnh, mổ xẻ ngữ pháp & luyện nói"
        : "Contextual vocab cards, grammar breakdown & shadowing",
      category: "study",
      recommendedTier: "balanced",
      starterPrompt: isVi
        ? "/grammar-breakdown Hãy phân tích cấu trúc câu và sắc thái từ vựng cho đoạn sau:"
        : "/grammar-breakdown Break down the grammar patterns and vocabulary nuance in this passage:",
      commands: ["/vocab-cards", "/grammar-breakdown", "/shadow-practice"],
    },
    {
      id: "research-critic",
      name: isVi ? "Đọc & phản biện Paper" : "Research Paper Critic",
      tagline: isVi
        ? "Tách giả thuyết, kiểm tra phương pháp & bằng chứng"
        : "Audit hypotheses, methodology, and evidence",
      category: "research",
      recommendedTier: "deep",
      starterPrompt: isVi
        ? "/critique Hãy phân tích luận điểm chính, phương pháp và hạn chế của tài liệu tôi sắp gửi."
        : "/critique Analyze the main claims, methods, and limitations of the paper I share.",
      commands: ["/critique", "/method-check"],
    },
    {
      id: "product-spec-studio",
      name: isVi ? "Xưởng đặc tả Sản phẩm" : "Product Spec Studio",
      tagline: isVi
        ? "Viết PRD, ADR & Test Matrix phối hợp mượt với /grill-me"
        : "Draft PRDs, ADRs & test matrices paired with /grill-me",
      category: "work",
      recommendedTier: "deep",
      starterPrompt: isVi
        ? "/grill-me /prd Hãy phỏng vấn nhanh rồi giúp tôi soạn PRD cho tính năng:"
        : "/grill-me /prd Interview me briefly, then draft a crisp PRD for this feature:",
      commands: ["/prd", "/adr", "/test-matrix"],
    },
    {
      id: "literature-review",
      name: isVi ? "Tổng quan Tài liệu (Lit Review)" : "Literature Review",
      tagline: isVi
        ? "Lập ma trận đa paper & chỉ ra khoảng trống nghiên cứu"
        : "Cross-paper synthesis matrix & research gap finder",
      category: "research",
      recommendedTier: "deep",
      starterPrompt: isVi
        ? "/lit-matrix Hãy tổng hợp ma trận so sánh các tài liệu nghiên cứu của tôi theo phương pháp và kết quả."
        : "/lit-matrix Build a synthesis matrix comparing my papers across methods, findings, and limits.",
      commands: ["/lit-matrix", "/research-gaps"],
    },
    {
      id: "python-data-lab",
      name: isVi ? "Phân tích dữ liệu Python" : "Python Data Lab",
      tagline: isVi
        ? "Chạy NumPy/Pandas/Matplotlib ngay bằng Pyodide WASM"
        : "Run NumPy, Pandas & Matplotlib live in Pyodide WASM",
      category: "research",
      recommendedTier: "deep",
      starterPrompt: isVi
        ? "/py-eda Hãy viết và chạy mã Python trực quan hóa dữ liệu của tôi."
        : "/py-eda Write and run Python code to explore and visualize my dataset.",
      commands: ["/py-eda", "/py-solve"],
    },
    {
      id: "vault-gardener",
      name: isVi ? "Xây dựng Vault tri thức" : "Zettelkasten Gardener",
      tagline: isVi
        ? "Tách ghi chú nguyên tử & gợi ý liên kết [[wiki]]"
        : "Atomic notes & semantic [[wiki]] links",
      category: "study",
      recommendedTier: "balanced",
      starterPrompt: isVi
        ? "/atomic-notes Hãy giúp tôi tách ý chính thành các ghi chú nguyên tử có liên kết."
        : "/atomic-notes Help me distill key concepts into linked atomic notes.",
      commands: ["/atomic-notes", "/find-links"],
    },
    {
      id: "office-analyst",
      name: isVi ? "Báo cáo & Bảng tính Office" : "Office Analyst",
      tagline: isVi
        ? "Soạn báo cáo DOCX/PPTX & bảng KPI XLSX có công thức"
        : "Executive DOCX/PPTX briefs & formula-driven XLSX KPI sheets",
      category: "work",
      recommendedTier: "balanced",
      starterPrompt: isVi
        ? "/exec-brief Hãy tổng hợp dữ liệu sau thành báo cáo điều hành gồm quyết định, rủi ro và hành động:"
        : "/exec-brief Turn the following data into an executive brief with decisions, risks, and actions:",
      commands: ["/exec-brief", "/kpi-sheet"],
    },
  ];
}
