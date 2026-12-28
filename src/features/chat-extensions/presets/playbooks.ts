import type { Locale } from "@/lib/i18n/translations";
import { pluginManifestV2 } from "../schemas";

export interface StarterPlaybookCard {
  id: string;
  name: string;
  tagline: string;
  recommendedTier: "fast" | "balanced" | "deep";
  starterPrompt: string;
  commands: string[];
}

export function playbooks(locale: Locale) {
  const tr = (vi: string, en: string) => (locale === "vi" ? vi : en);
  function bundle(
    id: string,
    name: string,
    instructionsMarkdown: string,
    commands: [string, string][]
  ) {
    return pluginManifestV2.parse({
      id,
      name,
      schemaVersion: 2,
      version: "1.0.0",
      description: instructionsMarkdown,
      skills: [{ slug: id, name, instructionsMarkdown }],
      commands: commands.map(([slug, prompt]) => ({
        slug,
        name: "/" + slug,
        description: prompt,
        skillSlug: id,
        promptTemplate: prompt + "\n{{input}}",
        argsSchema: { properties: { input: { type: "string" } } },
      })),
    });
  }
  return [
    bundle(
      "research-critic",
      tr("Đọc & phản biện paper", "Research Paper Critic"),
      tr(
        "Tách giả thuyết, bằng chứng, phương pháp và hạn chế. Ghi rõ phần thiếu dữ liệu.",
        "Separate hypotheses, evidence, methods and limitations. Identify missing data."
      ),
      [
        [
          "critique",
          tr(
            "Phản biện luận điểm chính và dẫn nguồn cho từng nhận xét.",
            "Critique the central claim and cite each observation."
          ),
        ],
        [
          "method-check",
          tr(
            "Kiểm tra mẫu, đối chứng, sai lệch và khả năng tái lập.",
            "Check sampling, controls, bias and reproducibility."
          ),
        ],
      ]
    ),
    bundle(
      "exam-sprint",
      tr("Ôn thi tốc chiến", "Exam Sprint"),
      tr(
        "Bám sát nguồn học, giải thích bẫy hay gặp và điều kiện áp dụng công thức.",
        "Ground practice in the source. Explain common traps and when formulas apply."
      ),
      [
        [
          "exam-drill",
          tr(
            "Ra 5 câu hỏi có phương án gây nhiễu. Đặt đáp án và giải thích ở cuối.",
            "Create 5 questions with plausible distractors. Put answers and rationale last."
          ),
        ],
        [
          "cheat-sheet",
          tr(
            "Tóm tắt công thức, đơn vị và ví dụ trong một trang.",
            "Make a one-page sheet with formulas, units and examples."
          ),
        ],
      ]
    ),
    bundle(
      "python-data-lab",
      tr("Phân tích dữ liệu Python", "Python Data Lab"),
      tr(
        "Ưu tiên chạy run_workspace_python (Pyodide WASM) với pandas/numpy/matplotlib để kiểm chứng số liệu và vẽ biểu đồ trực quan.",
        "Use run_workspace_python (Pyodide WASM) with pandas/numpy/matplotlib to verify calculations and plot clear charts."
      ),
      [
        [
          "py-eda",
          tr(
            "Dùng run_workspace_python khám phá dữ liệu, thống kê mô tả và vẽ biểu đồ phân phối.",
            "Use run_workspace_python for exploratory data analysis, summary stats, and distribution charts."
          ),
        ],
        [
          "py-solve",
          tr(
            "Giải bài toán bằng SymPy/NumPy trong run_workspace_python kèm kiểm chứng từng bước.",
            "Solve and verify step-by-step using SymPy/NumPy inside run_workspace_python."
          ),
        ],
      ]
    ),
    bundle(
      "office-analyst",
      tr("Phân tích dữ liệu & báo cáo", "Office Analyst"),
      tr(
        "Kiểm tra dữ liệu đầu vào, ghi rõ giả định. Dùng Artifact Studio để xuất DOCX, XLSX hoặc PPTX khi có công cụ.",
        "Check inputs and list assumptions. Use Artifact Studio for DOCX, XLSX or PPTX when available."
      ),
      [
        [
          "exec-brief",
          tr(
            "Soạn báo cáo DOCX hoặc slide PPTX gồm quyết định, số liệu, rủi ro và hành động.",
            "Prepare a DOCX brief or PPTX deck with decisions, metrics, risks and actions."
          ),
        ],
        [
          "kpi-sheet",
          tr(
            "Lập bảng KPI XLSX với công thức, mục tiêu và chênh lệch.",
            "Build an XLSX KPI sheet with formulas, targets and variances."
          ),
        ],
      ]
    ),
    bundle(
      "vault-gardener",
      tr("Tổng hợp tri thức Vault", "Zettelkasten Gardener"),
      tr(
        "Mỗi ghi chú chỉ giữ một ý, gắn nguồn và phân biệt liên kết sẵn có với gợi ý mới.",
        "Keep one idea per note, retain provenance and distinguish existing links from suggestions."
      ),
      [
        [
          "atomic-notes",
          tr(
            "Tách thành ghi chú nguyên tử có tiêu đề độc lập và nguồn.",
            "Split into atomic notes with standalone titles and sources."
          ),
        ],
        [
          "find-links",
          tr(
            "Đề xuất liên kết [[tiêu đề]] và giải thích quan hệ.",
            "Suggest [[title]] links and explain each relationship."
          ),
        ],
      ]
    ),
  ];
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
      recommendedTier: "balanced",
      starterPrompt: isVi
        ? "/exam-drill Hãy giúp tôi ôn tập trọng tâm các khái niệm dễ nhầm nhất."
        : "/exam-drill Help me drill the highest-yield, most confusable concepts.",
      commands: ["/exam-drill", "/cheat-sheet"],
    },
    {
      id: "research-critic",
      name: isVi ? "Đọc & phản biện Paper" : "Research Paper Critic",
      tagline: isVi
        ? "Tách giả thuyết, kiểm tra phương pháp & bằng chứng"
        : "Audit hypotheses, methodology, and evidence",
      recommendedTier: "deep",
      starterPrompt: isVi
        ? "/critique Hãy phân tích luận điểm chính, phương pháp và hạn chế của tài liệu tôi sắp gửi."
        : "/critique Analyze the main claims, methods, and limitations of the paper I share.",
      commands: ["/critique", "/method-check"],
    },
    {
      id: "python-data-lab",
      name: isVi ? "Phân tích dữ liệu Python" : "Python Data Lab",
      tagline: isVi
        ? "Chạy NumPy/Pandas/Matplotlib ngay bằng Pyodide WASM"
        : "Run NumPy, Pandas & Matplotlib live in Pyodide WASM",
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
      recommendedTier: "balanced",
      starterPrompt: isVi
        ? "/atomic-notes Hãy giúp tôi tách ý chính thành các ghi chú nguyên tử có liên kết."
        : "/atomic-notes Help me distill key concepts into linked atomic notes.",
      commands: ["/atomic-notes", "/find-links"],
    },
  ];
}
