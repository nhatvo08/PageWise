import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from "@codemirror/autocomplete";
import type { EditorState, Extension } from "@codemirror/state";
import type React from "react";
import {
  translations,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n/translations";
import type { UnitOption } from "@/lib/learning/units";
import { extractHeadings, listNoteBlocks, normalizeNoteKey } from "@/lib/notes/wikilink-parser";
import { isInsideCode, isInsideUrl } from "./cm-markdown-utils";

export interface AutocompleteNoteOption {
  id: string;
  title: string;
  aliases?: string[];
  content?: string;
  folderName?: string;
}

export interface AutocompleteDocOption {
  id: string;
  title: string;
}

export interface ObsidianAutocompleteSources {
  notes: AutocompleteNoteOption[];
  documents: AutocompleteDocOption[];
  tags: string[];
  units?: UnitOption[];
}

export interface ObsidianAutocompleteOptions {
  getLocale?: () => Locale;
  extraSources?: CompletionSource[];
}

function buildHeadingOrBlockCompletions(
  typed: string,
  hashIdx: number,
  from: number,
  suffix: string,
  notes: AutocompleteNoteOption[]
): CompletionResult | null {
  const noteQuery = typed.slice(0, hashIdx).trim();
  const headingQuery = typed.slice(hashIdx + 1).toLowerCase();
  const norm = normalizeNoteKey(noteQuery);
  const found = notes.find(
    (n) =>
      normalizeNoteKey(n.title) === norm ||
      (n.aliases || []).some((a) => normalizeNoteKey(a) === norm)
  );
  if (!found?.content) return null;

  if (headingQuery.startsWith("^")) {
    const options = listNoteBlocks(found.content)
      .filter((block) => block.id.toLowerCase().includes(headingQuery.slice(1)))
      .slice(0, 25)
      .map((block) => ({
        label: `${found.title}#^${block.id}`,
        displayLabel: "^" + block.id,
        detail: block.content.slice(0, 60),
        apply: `${found.title}#^${block.id}${suffix}`,
        type: "text",
      }));
    return { from, options, filter: false };
  }

  const headings = extractHeadings(found.content);
  const headingOptions: Completion[] = headings
    .filter((h) => !headingQuery || h.text.toLowerCase().includes(headingQuery))
    .slice(0, 25)
    .map((h) => ({
      label: `${found.title}#${h.text}`,
      displayLabel: `${"#".repeat(h.level)} ${h.text}`,
      detail: found.title,
      apply: `${found.title}#${h.text}${suffix}`,
      type: "text",
    }));
  return { from, options: headingOptions, filter: false };
}

function buildNoteCompletions(
  notes: AutocompleteNoteOption[],
  q: string,
  suffix: string,
  tr: (key: TranslationKey) => string
): Completion[] {
  const noteOptions: Completion[] = [];
  for (const n of notes) {
    const title = n.title.trim();
    if (!title) continue;
    const hay = `${title} ${(n.aliases || []).join(" ")}`.toLowerCase();
    if (q && !hay.includes(q)) continue;
    noteOptions.push({
      label: title,
      detail: n.folderName
        ? `\u00f0\u0178\u201c\u0081 ${n.folderName}`
        : tr("editorDetailNote"),
      apply: `${title}${suffix}`,
      boost: 10,
      type: "keyword",
    });
  }
  return noteOptions;
}

function buildDocCompletions(
  documents: AutocompleteDocOption[],
  q: string,
  suffix: string,
  tr: (key: TranslationKey) => string
): Completion[] {
  const docOptions: Completion[] = [];
  for (const d of documents) {
    if (
      q &&
      !d.title.toLowerCase().includes(q) &&
      !d.id.toLowerCase().includes(q) &&
      !"doc".startsWith(q)
    ) {
      continue;
    }
    docOptions.push({
      label: `doc:${d.title}`,
      displayLabel: `\u00f0\u0178\u201c\u2013 ${d.title}`,
      detail: tr("editorDetailDoc"),
      apply: `doc:${d.id}|${d.title}${suffix}`,
      boost: 5,
      type: "class",
    });
  }
  return docOptions;
}

function buildUnitCompletions(
  units: UnitOption[] | undefined,
  q: string,
  suffix: string
): Completion[] {
  if (!units || units.length === 0) return [];
  const unitOptions: Completion[] = [];
  for (const u of units.slice(0, 60)) {
    const lbl = u.displayLabel;
    if (
      q &&
      !lbl.toLowerCase().includes(q) &&
      !String(u.unitIndex).includes(q) &&
      !"unit".startsWith(q)
    ) {
      continue;
    }
    unitOptions.push({
      label: `unit:${u.unitIndex} ${lbl}`,
      displayLabel: `\u00f0\u0178\u201c\u008d ${lbl}`,
      detail: `#${u.unitIndex}`,
      apply: `unit:${u.unitIndex}|${lbl}${suffix}`,
      boost: 3,
      type: "constant",
    });
  }
  return unitOptions;
}

function buildWikiCompletions(
  before: string,
  pos: number,
  state: EditorState,
  sources: ObsidianAutocompleteSources,
  tr: (key: TranslationKey) => string
): CompletionResult | null {
  const wikiMatch = /(!?)\[\[([^\[\]\n]*)$/.exec(before);
  if (!wikiMatch) return null;

  const typed = wikiMatch[2];
  const from = pos - typed.length;
  const alreadyClosed = state.sliceDoc(pos, pos + 2) === "]]";
  const suffix = alreadyClosed ? "" : "]]";

  const docPrefix = /^doc:(.*)$/i.exec(typed);
  const unitPrefix = /^unit:(.*)$/i.exec(typed);

  // [[Doc Title#Heading]] / [[doc:id#Heading]]
  const hashIdx = typed.indexOf("#");
  if (hashIdx >= 0 && !docPrefix && !unitPrefix) {
    const headingResult = buildHeadingOrBlockCompletions(
      typed,
      hashIdx,
      from,
      suffix,
      sources.notes
    );
    if (headingResult) return headingResult;
  }

  const q = (docPrefix ? docPrefix[1] : unitPrefix ? unitPrefix[1] : typed)
    .trim()
    .toLowerCase();
  const noteOptions =
    !docPrefix && !unitPrefix
      ? buildNoteCompletions(sources.notes, q, suffix, tr)
      : [];
  const docOptions = !unitPrefix
    ? buildDocCompletions(sources.documents, q, suffix, tr)
    : [];
  const unitOptions = !docPrefix
    ? buildUnitCompletions(sources.units, q, suffix)
    : [];

  // Reserve balanced slots across categories so Docs and Units aren't crowded out by >25 notes
  const completionOptions: Completion[] = [
    ...noteOptions.slice(0, 14),
    ...docOptions.slice(0, 6),
    ...unitOptions.slice(0, 6),
  ];

  if (
    !docPrefix &&
    !unitPrefix &&
    q &&
    !sources.notes.some(
      (n) => normalizeNoteKey(n.title) === normalizeNoteKey(typed)
    )
  ) {
    completionOptions.push({
      label: typed.trim(),
      displayLabel: `\u00e2\u0153\u00a8 [[${typed.trim()}]]`,
      detail: tr("editorCreateNote"),
      apply: `${typed.trim()}${suffix}`,
      boost: 1,
      type: "variable",
    });
  }

  return { from, options: completionOptions, filter: false };
}

function buildTagCompletions(
  before: string,
  pos: number,
  tags: string[],
  tr: (key: TranslationKey) => string
): CompletionResult | null {
  const tagMatch = /(?:^|[\s([{-])#([\p{L}\p{N}_/-]*)$/u.exec(before);
  if (!tagMatch) return null;

  const typedTag = tagMatch[1];
  const hashOffset = before.length - typedTag.length - 1;
  if (hashOffset < 0) return null;
  if (/^\s*$/.test(before.slice(0, hashOffset))) return null;

  const from = pos - typedTag.length;
  const q = typedTag.toLowerCase();
  const completionOptions: Completion[] = tags
    .filter((t) => !q || t.toLowerCase().includes(q))
    .slice(0, 20)
    .map((t) => ({
      label: `#${t}`,
      displayLabel: `#${t}`,
      detail: tr("editorDetailTag"),
      apply: `${t} `,
      type: "property",
    }));
  if (completionOptions.length > 0) {
    return { from, options: completionOptions, filter: false };
  }
  return null;
}

export function createObsidianAutocompleteExtension(
  sourcesRef: React.MutableRefObject<ObsidianAutocompleteSources>,
  options: ObsidianAutocompleteOptions = {}
): Extension {
  const getLocale = options.getLocale ?? (() => "vi" as Locale);

  const source = (context: CompletionContext): CompletionResult | null => {
    const { state, pos } = context;
    const line = state.doc.lineAt(pos);
    const before = line.text.slice(0, pos - line.from);
    const column = pos - line.from;

    // Never autocomplete in fenced/inline code or inside a bare URL.
    if (isInsideCode(state, pos) || isInsideUrl(line.text, column)) return null;

    const locale = getLocale();
    const tr = (key: TranslationKey) => translations[locale][key];

    // 1. Check [[... wikilink / doc / unit / heading trigger
    const wikiResult = buildWikiCompletions(
      before,
      pos,
      state,
      sourcesRef.current,
      tr
    );
    if (wikiResult) return wikiResult;

    // 2. Check #tag autocomplete trigger. Never steal "# " / "## " headings at
    // the start of a line.
    return buildTagCompletions(before, pos, sourcesRef.current.tags, tr);
  };

  return autocompletion({
    override: [...(options.extraSources ?? []), source],
    activateOnTyping: true,
    maxRenderedOptions: 28,
    icons: false,
  });
}
