"use client";

import React, { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type { ArtifactKind, VersionedStudioArtifact } from "../schemas";
import { studioFence } from "../parser";
import { visualSource } from "../visual-source";

interface ArtifactRefineBarProps {
  artifact: VersionedStudioArtifact;
  draftCode: string;
  isDirty: boolean;
  locale: "vi" | "en";
  onRefine: (
    artifact: VersionedStudioArtifact,
    instruction: string,
    latestCode: string
  ) => void;
}

function getQuickChips(
  kind: ArtifactKind,
  isVi: boolean
): Array<{ label: string; prompt: string }> {
  if (kind === "html" || kind === "react") {
    return isVi
      ? [
          { label: "Đẹp hơn", prompt: "Cải thiện giao diện hiện đại, sắc nét và responsive hơn" },
          { label: "Thêm tương tác", prompt: "Bổ sung thêm tương tác và hiệu ứng trực quan hữu ích" },
          { label: "Dark mode", prompt: "Hỗ trợ giao diện tối (dark mode) hài hòa" },
        ]
      : [
          { label: "Polish UI", prompt: "Improve the visual design to be cleaner, modern, and responsive" },
          { label: "More interactive", prompt: "Add richer interactivity and helpful controls" },
          { label: "Dark mode", prompt: "Add clean dark mode styling" },
        ];
  }
  if (kind === "xlsx" || kind === "csv") {
    return isVi
      ? [
          { label: "Thêm công thức", prompt: "Thêm dòng tổng kết và phân tích bằng công thức Excel chuẩn (=SUM, =AVERAGE, =SUMIFS, =IFERROR) và định dạng tiền tệ/phần trăm" },
          { label: "Biểu đồ & Định dạng", prompt: "Định dạng bảng chuyên nghiệp (tiêu đề đậm, viền, freeze header, data bar) và thêm biểu đồ trực quan gắn với vùng dữ liệu" },
        ]
      : [
          { label: "Add formulas", prompt: "Add summary and analysis rows using Excel formulas (=SUM, =AVERAGE, =SUMIFS, =IFERROR) and apply number formatting" },
          { label: "Format & Chart", prompt: "Style the table professionally (bold headers, borders, freeze pane, data bars) and add a live-range chart" },
        ];
  }
  if (kind === "pptx") {
    return isVi
      ? [
          { label: "Thiết kế lại đẹp hơn", prompt: "Tối ưu bố cục slide, tránh tràn/chồng lấp chữ, dùng các layout đa dạng (title, big_stat, comparison, two_column) và thêm transitions" },
          { label: "Thêm speaker notes", prompt: "Bổ sung ghi chú diễn giả chi tiết cho từng slide để trình chiếu ở Presenter View" },
        ]
      : [
          { label: "Redesign slides", prompt: "Improve slide visual hierarchy with varied layouts (title, big_stat, comparison, two_column), fix any overflow/contrast issues, and add transitions" },
          { label: "Add notes", prompt: "Add detailed speaker notes to every slide for Presenter View" },
        ];
  }
  if (kind === "docx") {
    return isVi
      ? [
          { label: "Chuẩn hóa báo cáo", prompt: "Chuẩn hóa cấu trúc Heading 1-3 rõ ràng, thêm Mục lục [TOC], bảng tổng hợp và Header/Footer chuyên nghiệp" },
          { label: "Mở rộng chi tiết", prompt: "Mở rộng các mục quan trọng với số liệu, bảng so sánh và khung ghi chú nổi bật" },
        ]
      : [
          { label: "Format report", prompt: "Standardize Heading 1-3 hierarchy, insert a Table of Contents [TOC], summary table, and professional Header/Footer" },
          { label: "Expand detail", prompt: "Expand key sections with structured tables, concrete examples, and callout boxes" },
        ];
  }
  return isVi
    ? [
        { label: "Cải thiện", prompt: "Cải thiện chất lượng và độ rõ ràng của nội dung" },
        { label: "Mở rộng", prompt: "Mở rộng thêm chi tiết và ví dụ minh họa" },
      ]
    : [
        { label: "Improve", prompt: "Improve clarity, structure, and overall quality" },
        { label: "Expand", prompt: "Expand with deeper detail and concrete examples" },
      ];
}

export function buildArtifactRefinePrompt(opts: {
  artifact: VersionedStudioArtifact;
  instruction: string;
  latestCode: string;
  locale: "vi" | "en";
}): string {
  const { artifact, instruction, latestCode, locale } = opts;
  const visual = visualSource(artifact.kind,latestCode);
  const language = visual?.language ?? (["docx", "pptx", "xlsx", "whiteboard", "flashcards", "latex"].includes(artifact.kind)
    ? artifact.kind : artifact.kind === "markdown" ? "markdown" : artifact.codeLang);
  const source = visual?.source ?? latestCode;
  const isOffice = artifact.kind === "docx" || artifact.kind === "xlsx" || artifact.kind === "pptx";
  const rule = isOffice
    ? (locale === "vi"
      ? "Ưu tiên write_artifact với officeOps (thao tác có cấu trúc theo ô/vùng/slide/layer/mục heading) và kiểm tra qaReport trước khi trả lời. Giữ nguyên dữ liệu và lớp bị khóa ngoài yêu cầu."
      : "Prefer write_artifact with officeOps (structured cell/range/slide/layer/heading ops) and fix any qaReport issues before answering. Preserve unrelated data and locked layers.")
    : (locale === "vi"
      ? "Ưu tiên write_artifact với edits. Giữ dữ liệu, đơn vị, nguồn và lớp bị khóa trừ khi có yêu cầu thay đổi."
      : "Prefer write_artifact with edits. Preserve data, units, sources and locked layers unless explicitly asked to change them.");
  if (source.length > 14_000) {
    return (locale === "vi"
      ? "Hãy đọc bản đầy đủ bằng read_artifact rồi sửa bằng write_artifact với edits. Nếu thiếu bản gốc, hãy báo cho tôi. "
      : "Use read_artifact for the full source, then write_artifact with edits. Report if the source is unavailable. ") +
      'id="' + artifact.artifactKey + '" ... (truncated)\n' + instruction;
  }
  const snippet = studioFence({ id: artifact.artifactKey, title: artifact.title, language, content: source });

  if (locale === "vi") {
    return `Hãy chỉnh sửa Artifact "${artifact.title}" (id="${artifact.artifactKey}", loại: ${artifact.kind}) theo yêu cầu sau:
${instruction}
${rule}

Dưới đây là nội dung phiên bản mới nhất hiện tại (bao gồm các chỉnh sửa của tôi):
${snippet}

Hãy trả về phiên bản hoàn chỉnh mới, giữ nguyên \`title\` và \`id\` để gom phiên bản tự động.`;
  }

  return `Please refine Artifact "${artifact.title}" (id="${artifact.artifactKey}", kind: ${artifact.kind}) according to this request:
${instruction}
${rule}

Here is the latest version (including my edits):
${snippet}

Return the complete updated version while keeping the same \`title\` and \`id\` so versions group cleanly.`;
}

export const ArtifactRefineBar = React.memo(function ArtifactRefineBar({
  artifact,
  draftCode,
  isDirty,
  locale,
  onRefine,
}: ArtifactRefineBarProps) {
  const isVi = locale === "vi";
  const [instruction, setInstruction] = useState("");
  const t = translations[locale];
  const tooLarge = React.useMemo(() => (isDirty || !["markdown", "user_revision", "generated_file"].includes(artifact.metadata?.origin ?? "")) &&
    (visualSource(artifact.kind, draftCode)?.source.length ?? draftCode.length) > 14_000, [artifact, draftCode, isDirty]);
  const suggestions: Partial<Record<ArtifactKind, [string, string]>> = {
    chart: [t.studioChart, t.studioChartTip],
    whiteboard: [t.studioArrange, t.studioBoardTip],
    flashcards: [t.studioAdd, t.studioCardTip],
    latex: [t.studioMath, t.studioMathTip],
    mermaid: [t.studioDiagram, t.studioDiagramTip],
    svg: [t.studioDesign, t.studioDesignTip],
    code: [t.studioCode, t.studioCodeTip],
    ics: [t.studioCalendar, t.studioCalendarTip],
    json: [t.studioData, t.studioDataTip],
    xml: [t.studioData, t.studioDataTip],
    yaml: [t.studioData, t.studioDataTip],
    markdown: [t.studioOutline, t.studioOutlineTip],
    docx: [t.studioOutline, t.studioOutlineTip],
  };
  const suggestion = suggestions[artifact.kind];
  const chips = artifact.kind==="svg" ? [{label:t.studioTheme,prompt:t.studioThemeTip}] :
    artifact.kind==="chart" ? [{label:t.studioInsight,prompt:t.studioInsightTip}] : getQuickChips(artifact.kind, isVi);
  if (suggestion) chips.unshift({ label: suggestion[0], prompt: suggestion[1] });

  const submit = (text: string) => {
    const clean = text.trim();
    if (!clean || tooLarge) return;
    onRefine(artifact, clean, draftCode);
    setInstruction("");
  };

  if (tooLarge) return <p role="status" className="shrink-0 p-3 text-xs text-[var(--text-muted)]">{t.studioLargeVisual}</p>;
  return (
    <div
      className="@container border-t px-3 py-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(instruction);
        }}
        className="flex items-center gap-1.5"
      >
        <Sparkles
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: "var(--accent)" }}
        />
        <input
          type="text"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={
            isDirty
              ? isVi
                ? "Nhờ AI sửa tiếp (kèm chỉnh sửa của bạn)..."
                : "Refine with AI (includes your edits)..."
              : isVi
                ? "Nhập yêu cầu chỉnh sửa artifact này..."
                : "Ask AI to modify this artifact..."
          }
          className="flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <div className="hidden @min-[420px]:flex items-center gap-1 shrink-0">
          {chips.slice(0, 2).map((c) => (
            <button
              key={c.label}
              type="button"
              title={c.prompt}
              onClick={() => submit(c.prompt)}
              className="hidden first:block @min-[600px]:block rounded-full border px-2 py-1 text-[10.5px] cursor-pointer hover:opacity-85 whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={!instruction.trim()}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 shrink-0"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <Send className="h-3 w-3" />
          <span>{isVi ? "Gửi" : "Send"}</span>
        </button>
      </form>
    </div>
  );
});
