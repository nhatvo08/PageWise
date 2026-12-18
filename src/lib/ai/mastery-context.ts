import { computeDocumentMastery } from "@/lib/learning/mastery";

/**
 * Builds a concise, high-signal prompt block summarizing the learner's live
 * mastery state on this document (weak spots, missed topics, Feynman gaps)
 * so AI Tutor and Follow-ups automatically adapt without asking the user.
 */
export function buildDocumentMasteryPromptContext(
  documentId: string,
  locale: "vi" | "en",
  currentUnit?: number
): string {
  try {
    const report = computeDocumentMastery(documentId);
    if (
      report.overallScore === null &&
      report.weakSpotCount === 0 &&
      report.documentFeynmanScore === null
    ) {
      return "";
    }

    const lines: string[] = [];
    if (report.overallScore !== null) {
      lines.push(
        locale === "vi"
          ? `- Tổng quan thành thạo: ${report.overallScore}% (đã kiểm tra ${report.testedUnitsCount}/${report.totalUnits} mục — độ phủ ${report.coveragePercent}%).`
          : `- Overall mastery: ${report.overallScore}% (${report.testedUnitsCount}/${report.totalUnits} units assessed — ${report.coveragePercent}% coverage).`
      );
    }

    if (report.weakSpots.length > 0) {
      const topWeak = report.weakSpots.slice(0, 3).map((u) => {
        const gaps = u.missedTopics.slice(0, 2).join("; ");
        const feyn =
          u.latestFeynmanScore !== null && u.latestFeynmanScore < 68
            ? `Feynman ${u.latestFeynmanScore}/100`
            : "";
        const details = [gaps, feyn].filter(Boolean).join(" | ");
        return `  * ${u.unitLabel} (unit ${u.unitIndex}, ${u.masteryScore ?? 0}%)${details ? `: ${details}` : ""}`;
      });
      lines.push(
        locale === "vi"
          ? `- Lỗ hổng kiến thức cần ưu tiên củng cố:\n${topWeak.join("\n")}`
          : `- Priority knowledge gaps to reinforce:\n${topWeak.join("\n")}`
      );
    }

    if (currentUnit) {
      const cur = report.units.find((u) => u.unitIndex === currentUnit);
      if (cur && cur.status === "weak") {
        lines.push(
          locale === "vi"
            ? `- Mục hiện tại (${cur.unitLabel}) đang là điểm yếu (${cur.masteryScore ?? 0}%): hãy giải thích kỹ bản chất, lấy ví dụ đối chiếu và kiểm tra hiểu nhầm.`
            : `- Current unit (${cur.unitLabel}) is a weak spot (${cur.masteryScore ?? 0}%): emphasize core intuition, counter-examples, and misconception checks.`
        );
      }
    }

    if (lines.length === 0) return "";

    return locale === "vi"
      ? `\n\nTRẠNG THÁI HỌC TẬP HIỆN TẠI CỦA NGƯỜI HỌC (chủ động liên hệ và củng cố khi phù hợp):\n${lines.join("\n")}`
      : `\n\nLEARNER'S LIVE MASTERY STATE ON THIS DOCUMENT (proactively address weak spots when relevant):\n${lines.join("\n")}`;
  } catch {
    return "";
  }
}
