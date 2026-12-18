import type { PatternMatchResult } from "./types";

const MAX_HEADING_LENGTH = 140;

const PAGE_NUMBER_ONLY_RE =
  /^(?:[-–—•·|]*\s*(?:trang|page|p\.?|pp\.?)?\s*\d+(?:\s*(?:\/|of|trên)\s*\d+)?\s*[-–—•·|]*)$/i;
const DATE_ONLY_RE =
  /^(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}|(?:ngày\s+\d+\s+tháng\s+\d+\s+năm\s+\d+))$/i;
const URL_OR_EMAIL_RE = /^(?:https?:\/\/|www\.|mailto:|[\w.+-]+@[\w-]+\.[\w.-]+)/i;
const CITATION_LINE_RE = /^\[\d+\]\s+\S+/;
const FIGURE_TABLE_CAPTION_RE =
  /^(?:hình|bảng|biểu đồ|sơ đồ|fig\.?|figure|table|chart|diagram|box|listing)\s+\d+(?:\.\d+)?(?:\s*[:.–—-]|\s|$)/i;
const NUMERIC_DATA_ROW_RE = /^[\d\s.,%$₫€£¥+\-*/=<>()[\]:;|]+$/;

// Legal / VN administrative patterns
const LEGAL_PART_RE =
  /^(?:phần(?:\s+thứ)?\s+(?:nhất|hai|ba|tư|năm|sáu|bảy|tám|chín|mười|[IVXLCDM]+|\d+))(?:[\s:.\-–—]+.*)?$/i;
const LEGAL_CHAPTER_RE =
  /^(?:chương\s+(?:[IVXLCDM]+|\d+))\b(?:[\s:.\-–—]+.*)?$/i;
const LEGAL_SECTION_RE =
  /^(?:mục\s+(?:\d+|[IVXLCDM]+))\b(?:[\s:.\-–—]+.*)?$/i;
const LEGAL_SUBSECTION_RE =
  /^(?:tiểu\s+mục\s+(?:\d+|[IVXLCDM]+))\b(?:[\s:.\-–—]+.*)?$/i;
const LEGAL_ARTICLE_RE =
  /^(?:điều\s+\d+[a-z]?)(?:\.|:|\s+|$)/i;

// General book/academic chapter & part
const CHAPTER_RE =
  /^(?:chapter|chương|bài|unit|lesson|module|tuần|week|buổi|lecture)\s+(?:\d+|[IVXLCDM]+)\b(?:[\s:.\-–—]+.*)?$/i;
const PART_RE =
  /^(?:part|phần|tập|quyển|book)\s+(?:\d+|[IVXLCDM]+|[A-Z])\b(?:[\s:.\-–—]+.*)?$/i;
const APPENDIX_RE =
  /^(?:appendix|phụ\s+lục|annex|addendum)(?:\s+(?:[A-Z]|\d+|[IVXLCDM]+))?(?:[\s:.\-–—]+.*)?$/i;

// Literary headings
const LITERARY_MAJOR_RE =
  /^(?:prologue|epilogue|preface|foreword|afterword|acknowledgements?|acknowledgments?|dedication|introduction|lời\s+nói\s+đầu|lời\s+mở\s+đầu|lời\s+giới\s+thiệu|lời\s+tựa|lời\s+kết|lời\s+cảm\s+ơn|nhập\s+đề|mở\s+đầu|kết\s+luận|tổng\s+kết|hồi\s+(?:\d+|[IVXLCDM]+|thứ\s+\S+)|khúc\s+\d+)\b(?:[\s:.\-–—]+.*)?$/i;

// Academic standalone section keywords
const ACADEMIC_MAJOR_RE =
  /^(?:(?:\d+\.?\s+)?(?:abstract|tóm\s+tắt|keywords?|từ\s+khóa|introduction|giới\s+thiệu|đặt\s+vấn\s+đề|background|cơ\s+sở\s+lý\s+thuyết|related\s+work|literature\s+review|tổng\s+quan(?:\s+nghiên\s+cứu)?|methodology|methods?|phương\s+pháp(?:\s+nghiên\s+cứu)?|materials?\s+and\s+methods?|experimental\s+setup|experiments?|thực\s+nghiệm|results?|kết\s+quả(?:\s+nghiên\s+cứu)?|results?\s+and\s+discussion|discussion|thảo\s+luận|analysis|phân\s+tích|evaluation|đánh\s+giá|limitations?|hạn\s+chế|future\s+work|hướng\s+phát\s+triển|conclusions?|kết\s+luận|summary|references|bibliography|tài\s+liệu\s+tham\s+khảo|danh\s+mục\s+tài\s+liệu\s+tham\s+khảo|glossary|thuật\s+ngữ|index))(?:\s*[:.\-–—]?\s*)?$/i;

const ACADEMIC_SUB_RE =
  /^(?:định\s+lý|định\s+nghĩa|bổ\s+đề|hệ\s+quả|ví\s+dụ|bài\s+tập|câu\s+hỏi\s+ôn\s+tập|theorem|definition|lemma|corollary|proposition|example|exercise|exercises|problem\s+set)\s+(?:\d+(?:\.\d+)*|[IVXLCDM]+)?(?:[\s:.\-–—]+.*)?$/i;

// Technical / Business report keywords
const TECHNICAL_MAJOR_RE =
  /^(?:executive\s+summary|tóm\s+tắt\s+điều\s+hành|overview|tổng\s+quan|architecture|kiến\s+trúc(?:\s+hệ\s+thống)?|requirements?|yêu\s+cầu|specification|đặc\s+tả|implementation|triển\s+khai|deployment|vận\s+hành|security|bảo\s+mật|performance|hiệu\s+năng|testing|kiểm\s+thử|troubleshooting|khắc\s+phục\s+sự\s+cố|api\s+reference|changelog|faq|frequently\s+asked\s+questions|scope|phạm\s+vi|objectives?|mục\s+tiêu|recommendations?|khuyến\s+nghị|roadmap|lộ\s+trình|section\s+(?:[A-Z]|\d+|[IVXLCDM]+)(?:[\s:.\-–—]+.*)?)$/i;

// Numbering patterns
// Multi-level decimal: 1.1, 1.1.1, 2.3.4.1 (must be followed by whitespace and a letter/title)
const DECIMAL_MULTI_RE = /^(\d{1,2}(?:\.\d{1,2}){1,3})\.?\s+([^\d\s].+)$/;
// Single-level decimal: 1. Title or 1) Title (stricter to avoid numbered body lists)
const DECIMAL_SINGLE_RE = /^(\d{1,2})[.)]\s+([^\s].+)$/;
// Roman numeral prefix: I. Title, II. Title, IV - Title
const ROMAN_PREFIX_RE = /^([IVXLCDM]{1,6})[.)\-–—:]\s+([^\s].+)$/;
// Standalone Roman numeral (e.g., literary chapters "I", "IV", "XII")
const ROMAN_STANDALONE_RE = /^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV|XVI|XVII|XVIII|XIX|XX)$/;
// Alpha prefix: A. Overview, B. Details
const ALPHA_PREFIX_RE = /^([A-Z])[.)]\s+([A-ZÀ-Ỹ][^\s].+)$/;

const SECTION_DIVIDER_RE = /^(?:\*\s*\*\s*\*|-\s*-\s*-|—{3,}|={3,}|#{3,})$/;

export function cleanHeadingTitle(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/^[\s•·▪▫►▶▪]+/, "")
    .replace(/\s*[.·•…]{3,}\s*\d+\s*$/, "") // strip trailing TOC dot leaders
    .trim();
}

export function isLikelyFalsePositive(
  rawLine: string,
  options?: { allowLegalArticle?: boolean; hasStrongVisual?: boolean }
): boolean {
  const line = rawLine.replace(/\s+/g, " ").trim();
  if (!line || line.length < 2) return true;
  if (line.length > MAX_HEADING_LENGTH) return true;
  if (PAGE_NUMBER_ONLY_RE.test(line)) return true;
  if (DATE_ONLY_RE.test(line)) return true;
  if (URL_OR_EMAIL_RE.test(line)) return true;
  if (CITATION_LINE_RE.test(line)) return true;
  if (NUMERIC_DATA_ROW_RE.test(line)) return true;
  if (FIGURE_TABLE_CAPTION_RE.test(line) && !options?.hasStrongVisual) return true;

  // Must contain at least one letter (Unicode aware)
  if (!/\p{L}/u.test(line)) return true;

  // Reject table-of-contents header lines themselves if they are just noise? No, TOC parser handles them.
  // Reject prose sentences (long text ending with sentence punctuation, or containing multiple sentences)
  const isLegalArticle = options?.allowLegalArticle && LEGAL_ARTICLE_RE.test(line);
  if (!isLegalArticle) {
    if (/[;,]$/.test(line)) return true;
    if (/\.\s+\p{Lu}/u.test(line) && line.length > 55 && !/^\d+(?:\.\d+)*\./.test(line)) {
      return true;
    }
    if (line.endsWith(".") && line.length > 65 && !options?.hasStrongVisual) {
      return true;
    }
  }

  return false;
}

export function isAllCapsHeading(line: string): boolean {
  const cleaned = cleanHeadingTitle(line);
  if (cleaned.length < 4 || cleaned.length > 90) return false;
  if (isLikelyFalsePositive(cleaned)) return false;

  const letters = cleaned.match(/\p{L}/gu);
  if (!letters || letters.length < 3) return false;

  const upperLetters = cleaned.match(/\p{Lu}/gu) || [];
  const ratio = upperLetters.length / letters.length;
  // Require >= 85% uppercase letters and at most 12 words
  const words = cleaned.split(/\s+/);
  return ratio >= 0.85 && words.length <= 12 && !/[;,]/.test(cleaned);
}

/**
 * Classifies a single candidate line against multi-genre heading patterns.
 * Works across Academic, Legal/VN Administrative, Technical/Report, and Literary/General docs.
 */
export function matchHeadingPattern(
  rawLine: string,
  options?: {
    hasStrongVisual?: boolean;
    allowAllCaps?: boolean;
    allowStandaloneRoman?: boolean;
    allowDivider?: boolean;
  }
): PatternMatchResult {
  const cleaned = cleanHeadingTitle(rawLine);

  if (options?.allowDivider && SECTION_DIVIDER_RE.test(cleaned)) {
    return {
      matched: true,
      category: "divider",
      genreHint: "literary",
      rank: 2,
      confidence: 0.55,
      cleanTitle: cleaned,
    };
  }

  // Allow a one-letter chapter marker before the minimum length check.
  if (options?.allowStandaloneRoman && ROMAN_STANDALONE_RE.test(cleaned)) {
    return {
      matched: true,
      category: "roman_numbered",
      genreHint: "literary",
      rank: 1,
      confidence: 0.74,
      cleanTitle: cleaned,
    };
  }

  if (
    isLikelyFalsePositive(cleaned, {
      allowLegalArticle: true,
      hasStrongVisual: options?.hasStrongVisual,
    })
  ) {
    return { matched: false, rank: 4, confidence: 0, cleanTitle: cleaned };
  }

  // 1. Vietnamese Legal & Administrative hierarchy (highest specificity)
  if (LEGAL_PART_RE.test(cleaned)) {
    return {
      matched: true,
      category: "legal_part",
      genreHint: "legal_vn",
      rank: 1,
      confidence: 0.96,
      cleanTitle: cleaned,
    };
  }
  if (LEGAL_CHAPTER_RE.test(cleaned)) {
    return {
      matched: true,
      category: "legal_chapter",
      genreHint: "legal_vn",
      rank: 1,
      confidence: 0.95,
      cleanTitle: cleaned,
    };
  }
  if (LEGAL_SECTION_RE.test(cleaned)) {
    return {
      matched: true,
      category: "legal_section",
      genreHint: "legal_vn",
      rank: 2,
      confidence: 0.92,
      cleanTitle: cleaned,
    };
  }
  if (LEGAL_SUBSECTION_RE.test(cleaned)) {
    return {
      matched: true,
      category: "legal_subsection",
      genreHint: "legal_vn",
      rank: 3,
      confidence: 0.9,
      cleanTitle: cleaned,
    };
  }
  if (LEGAL_ARTICLE_RE.test(cleaned) && cleaned.length <= 120) {
    return {
      matched: true,
      category: "legal_article",
      genreHint: "legal_vn",
      rank: 3,
      confidence: 0.92,
      cleanTitle: cleaned,
    };
  }

  // 2. General Chapter / Part / Appendix
  if (PART_RE.test(cleaned)) {
    return {
      matched: true,
      category: "part",
      genreHint: "academic",
      rank: 1,
      confidence: 0.93,
      cleanTitle: cleaned,
    };
  }
  if (CHAPTER_RE.test(cleaned)) {
    return {
      matched: true,
      category: "chapter",
      genreHint: "academic",
      rank: 1,
      confidence: 0.94,
      cleanTitle: cleaned,
    };
  }
  if (APPENDIX_RE.test(cleaned)) {
    return {
      matched: true,
      category: "appendix",
      genreHint: "academic",
      rank: 1,
      confidence: 0.9,
      cleanTitle: cleaned,
    };
  }

  // 3. Academic & Technical canonical section headings
  if (ACADEMIC_MAJOR_RE.test(cleaned)) {
    return {
      matched: true,
      category: "academic_major",
      genreHint: "academic",
      rank: 1,
      confidence: 0.9,
      cleanTitle: cleaned,
    };
  }
  if (TECHNICAL_MAJOR_RE.test(cleaned)) {
    return {
      matched: true,
      category: "technical_major",
      genreHint: "technical",
      rank: 1,
      confidence: 0.85,
      cleanTitle: cleaned,
    };
  }
  if (LITERARY_MAJOR_RE.test(cleaned)) {
    return {
      matched: true,
      category: "literary_major",
      genreHint: "literary",
      rank: 1,
      confidence: 0.88,
      cleanTitle: cleaned,
    };
  }
  if (ACADEMIC_SUB_RE.test(cleaned) && cleaned.length <= 100) {
    return {
      matched: true,
      category: "academic_sub",
      genreHint: "academic",
      rank: 3,
      confidence: 0.78,
      cleanTitle: cleaned,
    };
  }

  // 4. Multi-level decimal numbering (e.g., 1.1, 2.3.1, 1.2.3.4)
  const decMulti = DECIMAL_MULTI_RE.exec(cleaned);
  if (decMulti) {
    const numStr = decMulti[1];
    const body = decMulti[2].trim();
    const parts = numStr.split(".");
    const firstNum = parseInt(parts[0], 10);
    // Guard against dates/versions/floats like "3.14 is pi" or "2024.05 report"
    if (
      firstNum >= 1 &&
      firstNum <= 40 &&
      parts.every((p) => parseInt(p, 10) <= 50) &&
      body.length >= 2 &&
      body.length <= 115 &&
      !/^(?:%|triệu|tỷ|million|billion|usd|vnd|kg|cm|mm|mb|gb)\b/i.test(body)
    ) {
      const depth = Math.min(4, parts.length);
      return {
        matched: true,
        category: "decimal_numbered",
        genreHint: "technical",
        rank: depth,
        confidence: options?.hasStrongVisual ? 0.93 : 0.86,
        cleanTitle: cleaned,
      };
    }
  }

  // 5. Roman numeral prefix (I. Overview, II. Architecture)
  const romanPrefix = ROMAN_PREFIX_RE.exec(cleaned);
  if (romanPrefix) {
    const body = romanPrefix[2].trim();
    if (body.length >= 2 && body.length <= 100 && /^\p{Lu}/u.test(body)) {
      return {
        matched: true,
        category: "roman_numbered",
        genreHint: "academic",
        rank: 1,
        confidence: options?.hasStrongVisual ? 0.92 : 0.82,
        cleanTitle: cleaned,
      };
    }
  }

  // 6. Single-level decimal heading (1. Introduction) — stricter to filter numbered prose lists
  const decSingle = DECIMAL_SINGLE_RE.exec(cleaned);
  if (decSingle) {
    const num = parseInt(decSingle[1], 10);
    const body = decSingle[2].trim();
    const startsUpper = /^\p{Lu}/u.test(body);
    const wordCount = body.split(/\s+/).length;
    const looksLikeHeading =
      num >= 1 &&
      num <= 30 &&
      startsUpper &&
      body.length >= 3 &&
      body.length <= 85 &&
      wordCount <= 12 &&
      !body.endsWith(".") &&
      !body.endsWith(";");

    if (looksLikeHeading && (options?.hasStrongVisual || wordCount <= 9)) {
      return {
        matched: true,
        category: "decimal_numbered",
        genreHint: "academic",
        rank: 1,
        confidence: options?.hasStrongVisual ? 0.88 : 0.72,
        cleanTitle: cleaned,
      };
    }
  }

  // 7. Alpha prefix (A. Background, B. Implementation)
  const alphaPrefix = ALPHA_PREFIX_RE.exec(cleaned);
  if (alphaPrefix) {
    const body = alphaPrefix[2].trim();
    const wordCount = body.split(/\s+/).length;
    if (body.length <= 85 && wordCount <= 10 && !body.endsWith(".")) {
      return {
        matched: true,
        category: "alpha_numbered",
        genreHint: "technical",
        rank: 2,
        confidence: options?.hasStrongVisual ? 0.84 : 0.68,
        cleanTitle: cleaned,
      };
    }
  }

  // 9. Standalone ALL-CAPS heading
  if (options?.allowAllCaps && isAllCapsHeading(cleaned)) {
    return {
      matched: true,
      category: "all_caps",
      genreHint: "general",
      rank: 1,
      confidence: options?.hasStrongVisual ? 0.84 : 0.66,
      cleanTitle: cleaned,
    };
  }

  return { matched: false, rank: 4, confidence: 0, cleanTitle: cleaned };
}
