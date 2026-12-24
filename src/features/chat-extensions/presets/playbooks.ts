import type { Locale } from "@/lib/i18n/translations";
import { pluginManifestV2 } from "../schemas";

export function playbooks(locale: Locale) {
  const tr = (vi: string, en: string) => locale === "vi" ? vi : en;
  function bundle(id: string, name: string, instructionsMarkdown: string, commands: [string, string][]) {
    return pluginManifestV2.parse({
      id, name, schemaVersion: 2, version: "1.0.0", description: instructionsMarkdown,
      skills: [{ slug: id, name, instructionsMarkdown }],
      commands: commands.map(([slug, prompt]) => ({
        slug, name: "/" + slug, description: prompt, skillSlug: id,
        promptTemplate: prompt + "\n{{input}}",
        argsSchema: { properties: { input: { type: "string" } } },
      })),
    });
  }
  return [
    bundle("research-critic", tr("Đọc & phản biện paper", "Research Paper Critic"),
      tr("Tách giả thuyết, bằng chứng, phương pháp và hạn chế. Ghi rõ phần thiếu dữ liệu.",
        "Separate hypotheses, evidence, methods and limitations. Identify missing data."), [
        ["critique", tr("Phản biện luận điểm chính và dẫn nguồn cho từng nhận xét.", "Critique the central claim and cite each observation.")],
        ["method-check", tr("Kiểm tra mẫu, đối chứng, sai lệch và khả năng tái lập.", "Check sampling, controls, bias and reproducibility.")],
      ]),
    bundle("exam-sprint", tr("Ôn thi tốc chiến", "Exam Sprint"),
      tr("Bám sát nguồn học, giải thích bẫy hay gặp và điều kiện áp dụng công thức.",
        "Ground practice in the source. Explain common traps and when formulas apply."), [
        ["exam-drill", tr("Ra 5 câu hỏi có phương án gây nhiễu. Đặt đáp án và giải thích ở cuối.", "Create 5 questions with plausible distractors. Put answers and rationale last.")],
        ["cheat-sheet", tr("Tóm tắt công thức, đơn vị và ví dụ trong một trang.", "Make a one-page sheet with formulas, units and examples.")],
      ]),
    bundle("office-analyst", tr("Phân tích dữ liệu & báo cáo", "Office Analyst"),
      tr("Kiểm tra dữ liệu đầu vào, ghi rõ giả định. Dùng Artifact Studio để xuất DOCX, XLSX hoặc PPTX khi có công cụ.",
        "Check inputs and list assumptions. Use Artifact Studio for DOCX, XLSX or PPTX when available."), [
        ["exec-brief", tr("Soạn báo cáo DOCX hoặc slide PPTX gồm quyết định, số liệu, rủi ro và hành động.", "Prepare a DOCX brief or PPTX deck with decisions, metrics, risks and actions.")],
        ["kpi-sheet", tr("Lập bảng KPI XLSX với công thức, mục tiêu và chênh lệch.", "Build an XLSX KPI sheet with formulas, targets and variances.")],
      ]),
    bundle("vault-gardener", tr("Tổng hợp tri thức Vault", "Zettelkasten Gardener"),
      tr("Mỗi ghi chú chỉ giữ một ý, gắn nguồn và phân biệt liên kết sẵn có với gợi ý mới.",
        "Keep one idea per note, retain provenance and distinguish existing links from suggestions."), [
        ["atomic-notes", tr("Tách thành ghi chú nguyên tử có tiêu đề độc lập và nguồn.", "Split into atomic notes with standalone titles and sources.")],
        ["find-links", tr("Đề xuất liên kết [[tiêu đề]] và giải thích quan hệ.", "Suggest [[title]] links and explain each relationship.")],
      ]),
  ];
}
