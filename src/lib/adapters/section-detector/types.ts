import type { TocSource } from "../types";

export type DocumentGenre =
  | "academic"
  | "legal_vn"
  | "technical"
  | "literary"
  | "general";

export type PatternCategory =
  | "legal_part"
  | "legal_chapter"
  | "legal_section"
  | "legal_subsection"
  | "legal_article"
  | "chapter"
  | "part"
  | "appendix"
  | "academic_major"
  | "academic_sub"
  | "technical_major"
  | "literary_major"
  | "decimal_numbered"
  | "roman_numbered"
  | "alpha_numbered"
  | "all_caps"
  | "divider";

export interface PatternMatchResult {
  matched: boolean;
  category?: PatternCategory;
  genreHint?: DocumentGenre;
  /** Semantic base rank (1 = highest, 4 = deepest) */
  rank: number;
  /** Confidence in 0..1 */
  confidence: number;
  /** Normalized display title */
  cleanTitle: string;
}

export interface HeadingCandidate {
  title: string;
  unitIndex: number;
  /** Raw rank/level signal (1..6) before normalization */
  rawLevel: number;
  /** Optional explicit semantic tag or OpenXML outline level */
  fromSemantic?: boolean;
  /** Typography / layout boost (0..1) */
  visualScore?: number;
  /** Pattern match metadata if already evaluated */
  pattern?: PatternMatchResult;
  source: TocSource;
  anchor?: string;
}

export interface ParsedTocEntry {
  title: string;
  logicalPage: number;
  level: number;
}

export interface TocPageParseResult {
  tocPageNumbers: number[];
  entries: ParsedTocEntry[];
  calibratedOffset: number;
  matchRatio: number;
}

export interface SmartSplitOptions {
  /** Split into a new unit when normalized level <= maxPrimarySplitLevel (default 2) */
  maxPrimarySplitLevel?: number;
  /** Also split on level 3 when accumulated text exceeds this threshold (default 2500) */
  level3SplitCharThreshold?: number;
  /** Soft max chars before splitting heading-less prose (default 3500) */
  fallbackMaxChars?: number;
}
