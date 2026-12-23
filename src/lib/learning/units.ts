import type { Locale } from "@/lib/i18n/translations";
import type { DocumentDetail } from "@/components/viewer/types";
import type { SupportedFileType } from "@/lib/adapters/types";

export interface UnitOption {
  unitIndex: number;
  shortLabel: string;
  heading: string;
  displayLabel: string;
  level: number;
}

export function formatUnitPrefix(
  fileType: SupportedFileType,
  unitIndex: number,
  locale: Locale = "vi"
): string {
  const labels: Partial<Record<SupportedFileType, string[]>> = {
    xlsx:["Sheet","Sheet"], csv:["Sheet","Sheet"], image:["Ảnh","Image"], audio:["Đoạn","Segment"],
    video:["Đoạn","Segment"], code:["Phần","Cell"], file:["Tệp","File"]
  };
  const pair = labels[fileType];
  if(pair) return pair[locale==="vi"?0:1]+" "+unitIndex;
  if (fileType === "pdf") {
    return locale === "vi" ? `Trang ${unitIndex}` : `Page ${unitIndex}`;
  }
  if (fileType === "pptx") {
    return `Slide ${unitIndex}`;
  }
  if (fileType === "epub") {
    return locale === "vi" ? `Chương ${unitIndex}` : `Chapter ${unitIndex}`;
  }
  if (fileType === "txt") {
    return locale === "vi" ? `Phần ${unitIndex}` : `Part ${unitIndex}`;
  }
  return locale === "vi" ? `Mục ${unitIndex}` : `Section ${unitIndex}`;
}

export function formatUnitDisplayLabel(
  shortLabel: string,
  heading?: string,
  maxHeadingLen = 48
): string {
  const cleanHeading = (heading || "").replace(/\s+/g, " ").trim();
  if (
    !cleanHeading ||
    cleanHeading.toLowerCase() === shortLabel.toLowerCase() ||
    cleanHeading.toLowerCase().startsWith(shortLabel.toLowerCase() + " ")
  ) {
    return cleanHeading
      ? cleanHeading.length > maxHeadingLen + 12
        ? `${cleanHeading.slice(0, maxHeadingLen + 11)}…`
        : cleanHeading
      : shortLabel;
  }
  const trimmed =
    cleanHeading.length > maxHeadingLen
      ? `${cleanHeading.slice(0, maxHeadingLen - 1)}…`
      : cleanHeading;
  return `${shortLabel} · ${trimmed}`;
}

export function buildDocumentUnits(
  doc: Pick<DocumentDetail, "fileType" | "totalUnits" | "sections" | "toc">,
  locale: Locale = "vi"
): UnitOption[] {
  const total = Math.max(1, doc.totalUnits || doc.sections.length || 1);
  const sectionMap = new Map(doc.sections.map((s) => [s.unitIndex, s]));

  // Map exact TOC titles per unitIndex (preferring the highest-level / first TOC item on that unit)
  const tocByUnit = new Map<number, { title: string; level: number }>();
  for (const item of doc.toc) {
    const level = Math.min(4, Math.max(1, item.level || 1));
    const existing = tocByUnit.get(item.unitIndex);
    if (!existing || level < existing.level) {
      tocByUnit.set(item.unitIndex, {
        title: item.title.trim(),
        level,
      });
    }
  }

  // For PDFs with chapter bookmarks/headings, carry the active chapter heading across subsequent pages
  const sortedToc = [...doc.toc].sort((a, b) => a.unitIndex - b.unitIndex);
  const syntheticPageRe = /^(?:trang|page)\s+\d+$/i;
  const syntheticPrefixRe = /^(?:trang|page)\s+\d+\s*[·:-]\s*/i;

  const units: UnitOption[] = [];
  let activePdfChapter = "";

  for (let i = 1; i <= total; i++) {
    const sec = sectionMap.get(i);
    const tocEntry = tocByUnit.get(i);

    if (doc.fileType === "pdf" && tocEntry) {
      // Ignore synthetic "Trang N" / "Page N" fallback titles when tracking active chapter
      if (!syntheticPageRe.test(tocEntry.title)) {
        activePdfChapter = tocEntry.title.replace(syntheticPrefixRe, "");
      }
    }

    const shortLabel =
      sec?.unitLabel || formatUnitPrefix(doc.fileType, i, locale);

    let heading = "";
    if (tocEntry?.title && !syntheticPageRe.test(tocEntry.title)) {
      heading = tocEntry.title
        .replace(syntheticPrefixRe, "")
        .replace(/^\d+\.\s*/, "")
        .trim();
    } else if (sec?.heading) {
      heading = sec.heading.trim();
    } else if (doc.fileType === "pdf" && activePdfChapter) {
      heading = activePdfChapter;
    } else if (doc.fileType === "pdf" && sortedToc.length > 0) {
      const prevToc = [...sortedToc]
        .reverse()
        .find((t) => t.unitIndex <= i && !syntheticPageRe.test(t.title));
      if (prevToc) {
        heading = prevToc.title.replace(syntheticPrefixRe, "").trim();
      }
    }

    units.push({
      unitIndex: i,
      shortLabel,
      heading,
      displayLabel: formatUnitDisplayLabel(shortLabel, heading),
      level: tocEntry?.level || 1,
    });
  }

  return units;
}

export function getUnitOption(
  units: UnitOption[],
  unitIndex: number,
  fileType: SupportedFileType,
  locale: Locale = "vi"
): UnitOption {
  const found = units.find((u) => u.unitIndex === unitIndex);
  if (found) return found;
  const shortLabel = formatUnitPrefix(fileType, unitIndex, locale);
  return {
    unitIndex,
    shortLabel,
    heading: "",
    displayLabel: shortLabel,
    level: 1,
  };
}
