import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { readSlideRelationships, toArray } from "@/lib/adapters/pptx-structure";
import { readWord } from "./word-import";
import { readSlideScene, renderSlides } from "./slide-codec";
import { exportWord } from "./word-export";
import { XMLParser } from "fast-xml-parser";
import { readSpreadsheet, writeSpreadsheet } from "./xlsx-codec";
import {
  buildIcsCalendarBuffer,
  buildPdfBufferFromMarkdown,
} from "@/lib/chat-files/file-generation-docs";
import { buildPptxBufferFromSlides } from "@/lib/chat-files/file-generation-office";
import {
  resolveChatAttachmentFile,
  resolveGeneratedFile,
} from "@/lib/chat-files/resolvers";
import {
  getWorkspaceFileRowById,
  resolveWorkspaceStoredFile,
} from "@/lib/chat-files/workspace-file-storage";
import { ApiError } from "@/shared/api/route-handler";
import type { StudioArtifact } from "./schemas";
import { resolveArtifactKind } from "./formats";
import { epubAdapter } from "@/lib/adapters/epub";
import {
  parseIcsEvents,
  parseSlideDeckFromCode,
  parseWorkbookFromCode,
  serializeSheetToCsv,
  type ArtifactExportRequest,
  type SlideItemData,
  type SlideThemeId,
  type ZipEntryPreview,
} from "./structured-types";

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "markdown",
  "json",
  "yaml",
  "yml",
  "xml",
  "csv",
  "tsv",
  "html",
  "htm",
  "css",
  "js",
  "jsx",
  "ts",
  "tsx",
  "py",
  "sql",
  "sh",
  "toml",
  "ini",
  "env",
  "svg",
  "mmd",
  "tex",
  "ics",
]);

function collectXmlStrings(node: unknown, out: string[]): void {
  if (typeof node === "string") {
    const trimmed = node.trim();
    if (trimmed) out.push(trimmed);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectXmlStrings(item, out);
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === "a:t" || k === "t") {
        collectXmlStrings(v, out);
      } else if (!k.startsWith("@_")) {
        collectXmlStrings(v, out);
      }
    }
  }
}

async function parsePptxBufferToDeck(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new XMLParser({ ignoreAttributes: false, trimValues: true, parseTagValue: false });
  const fallback = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(/slide(\d+)\.xml/i.exec(a)?.[1] ?? 0);
      const nb = Number(/slide(\d+)\.xml/i.exec(b)?.[1] ?? 0);
      return na - nb;
    });

  const presentationPath="ppt/presentation.xml";
  const main=await zip.file(presentationPath)?.async("text");
  const presentation=main ? parser.parse(main)?.["p:presentation"] : null;
  const size=presentation?.["p:sldSz"];
  const dimensions={width:Number(size?.["@_cx"]) || 12192000,height:Number(size?.["@_cy"]) || 6858000};
  const links=await readSlideRelationships(zip,presentationPath,parser);
  const ordered=toArray(presentation?.["p:sldIdLst"]?.["p:sldId"]).flatMap(id=>{
    const link=links.find(l=>l.id===id?.["@_r:id"] && l.type==="slide");
    return link && zip.file(link.target) ? [link.target] : [];
  });
  const slidePaths=ordered.length ? ordered : fallback;
  const slides: SlideItemData[] = [];
  let theme: SlideThemeId = "corporate";
  for (let i = 0; i < slidePaths.length; i++) {
    const xml = await zip.files[slidePaths[i]].async("string");
    const parsed = parser.parse(xml);
    const texts: string[] = [];
    collectXmlStrings(parsed, texts);

    const title = texts[0] || `Slide ${i + 1}`;
    const rest = texts.slice(1);
    const relationships=await readSlideRelationships(zip,slidePaths[i],parser);
    const number=/slide(\d+)\.xml$/i.exec(slidePaths[i])?.[1] ?? i+1;
    const notesPath = relationships.find(r=>r.type==="notesslide")?.target ?? "ppt/notesSlides/notesSlide"+number+".xml";
    let notes: string | undefined;
    if (zip.files[notesPath]) {
      const notesXml = await zip.files[notesPath].async("string");
      const notesTexts: string[] = [];
      collectXmlStrings(parser.parse(notesXml), notesTexts);
      if (notesTexts.length > 0) notes = notesTexts.join("\n");
    }

    const custom = await readSlideScene(xml,notes,dimensions,zip,slidePaths[i]);
    if (custom) {
      theme = custom.theme;
      slides.push(custom.slide);
      continue;
    }
    const settings=parsed?.["p:sld"];
    const effect=settings?.["p:transition"];
    slides.push({
      hidden:["0","false"].includes(settings?.["@_show"]) || undefined,
      transition:effect?.["p:fade"]!==undefined ? "fade" : effect?.["p:push"]!==undefined ? "push"
        : effect?.["p:wipe"]!==undefined ? "wipe" : undefined,
      title,
      bullets: rest.length > 0 ? rest : undefined,
      notes,
      layout: i === 0 ? "title" : "content",
    });
  }

  return {
    theme,
    slides:
      slides.length > 0 ? slides : [{ title: "Slide 1", bullets: [] }],
  };
}

async function parseZipBufferToPreview(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const entries: ZipEntryPreview[] = [];
  const names = Object.keys(zip.files).sort().slice(0, 120);

  for (const name of names) {
    const file = zip.files[name];
    if (file.dir) continue;
    const ext = path.extname(name).replace(/^\./, "").toLowerCase();
    const isText = TEXT_EXTENSIONS.has(ext);
    const rawBuf = await file.async("nodebuffer");
    let content: string | undefined;
    if (isText && rawBuf.byteLength <= 150_000) {
      content = rawBuf.toString("utf8");
    }
    entries.push({
      path: name,
      size: rawBuf.byteLength,
      isText,
      content,
    });
  }
  return { entries };
}

export async function inspectFileBufferToArtifact(opts: {
  id: string;
  fileName: string;
  storedFileName?: string;
  fileUrl: string;
  buffer: Buffer;
  origin: "generated_file" | "workspace_file" | "attachment";
}): Promise<StudioArtifact> {
  const ext = path.extname(opts.fileName).replace(/^\./, "").toLowerCase();
  const baseMeta = {
    fileName: opts.fileName,
    storedFileName: opts.storedFileName,
    fileUrl: opts.fileUrl,
    size: opts.buffer.byteLength,
    origin: opts.origin,
  };

  if (ext === "xlsx") {
    const sheets = await readSpreadsheet(opts.buffer);
    return {
      id: opts.id,
      artifactKey: `xlsx:${opts.fileName.toLowerCase()}`,
      title: opts.fileName,
      kind: "xlsx",
      codeLang: "json",
      code: JSON.stringify({ sheets }, null, 2),
      source: "ai",
      metadata: baseMeta,
    };
  }

  if (ext === "pptx") {
    const deck = await parsePptxBufferToDeck(opts.buffer);
    return {
      id: opts.id,
      artifactKey: `pptx:${opts.fileName.toLowerCase()}`,
      title: opts.fileName,
      kind: "pptx",
      codeLang: "json",
      code: JSON.stringify(deck, null, 2),
      source: "ai",
      metadata: baseMeta,
    };
  }

  if (ext === "docx") {
    return {
      id: opts.id,
      artifactKey: `docx:${opts.fileName.toLowerCase()}`,
      title: opts.fileName,
      kind: "docx",
      codeLang: "markdown",
      code: await readWord(opts.buffer),
      source: "ai",
      metadata: baseMeta,
    };
  }

  if (ext === "zip") {
    const archive = await parseZipBufferToPreview(opts.buffer);
    return {
      id: opts.id,
      artifactKey: `zip:${opts.fileName.toLowerCase()}`,
      title: opts.fileName,
      kind: "zip",
      codeLang: "json",
      code: JSON.stringify(archive, null, 2),
      source: "ai",
      metadata: baseMeta,
    };
  }

  if (ext === "pdf") {
    return {
      id: opts.id,
      artifactKey: `pdf:${opts.fileName.toLowerCase()}`,
      title: opts.fileName,
      kind: "pdf",
      codeLang: "pdf",
      code: "",
      source: "ai",
      metadata: baseMeta,
    };
  }

  const fileKind = resolveArtifactKind(opts.fileName);
  if (fileKind === "image" || fileKind === "audio") {
    return {
      id: opts.id,
      artifactKey: `${fileKind}:${opts.fileName.toLowerCase()}`,
      title: opts.fileName,
      kind: fileKind,
      codeLang: ext,
      code: "",
      source: "ai",
      metadata: baseMeta,
    };
  }

  const book = ext === "epub" ? await epubAdapter.parse(opts.buffer, opts.fileName) : null;
  const text = book
    ? book.sections.map(s => "## " + s.heading + "\n\n" + s.plainText).join("\n\n---\n\n")
    : opts.buffer.toString("utf8");
  const kind = book ? "markdown" : fileKind;

  return {
    id: opts.id,
    artifactKey: `${kind}:${opts.fileName.toLowerCase()}`,
    title: opts.fileName,
    kind,
    codeLang: book ? "markdown" : ext || "text",
    code: text,
    source: "ai",
    metadata: baseMeta,
  };
}

export async function inspectStoredArtifactFile(opts: {
  source: "generated" | "workspace" | "attachment";
  fileRef: string;
  displayName?: string;
}): Promise<StudioArtifact> {
  if (opts.source === "generated") {
    const rawName = opts.fileRef.split("/").pop() || opts.fileRef;
    const storedName = decodeURIComponent(rawName);
    const resolved = resolveGeneratedFile(storedName);
    if (!resolved) throw new ApiError(404, "Generated file not found");
    const buffer = fs.readFileSync(resolved.filePath);
    const displayName = opts.displayName?.trim() || storedName;
    return inspectFileBufferToArtifact({
      id: `gen:${storedName}`,
      fileName: displayName,
      storedFileName: storedName,
      fileUrl: `/api/chat/generated-files/${encodeURIComponent(storedName)}`,
      buffer,
      origin: "generated_file",
    });
  }

  if (opts.source === "attachment") {
    const rawName = opts.fileRef.split("/").pop() || opts.fileRef;
    const storedName = decodeURIComponent(rawName);
    const resolved = resolveChatAttachmentFile(storedName);
    if (!resolved) throw new ApiError(404, "Attachment not found");
    const buffer = fs.readFileSync(resolved.filePath);
    const displayName = opts.displayName?.trim() || storedName;
    return inspectFileBufferToArtifact({
      id: `att:${storedName}`,
      fileName: displayName,
      storedFileName: storedName,
      fileUrl: `/api/ai/chat/attachments/${encodeURIComponent(storedName)}`,
      buffer,
      origin: "attachment",
    });
  }

  const row = getWorkspaceFileRowById(opts.fileRef);
  if (!row) throw new ApiError(404, "Workspace file not found");
  const fullPath = resolveWorkspaceStoredFile(row.storedFileName);
  if (!fullPath) throw new ApiError(404, "Workspace file missing on disk");
  const buffer = fs.readFileSync(fullPath);
  return inspectFileBufferToArtifact({
    id: `ws:${row.id}`,
    fileName: opts.displayName?.trim() || row.originalName,
    storedFileName: row.storedFileName,
    fileUrl: `/api/chat/workspace-files/${encodeURIComponent(row.id)}`,
    buffer,
    origin: "workspace_file",
  });
}

export async function buildExportedArtifactBinary(
  req: ArtifactExportRequest
): Promise<{ buffer: Buffer; mediaType: string; fileName: string }> {
  const safeStem = (req.fileName || req.title)
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "artifact";

  if (req.format === "xlsx") {
    const wb = parseWorkbookFromCode(req.content, "xlsx");
    if (wb.sheets.length > 20 || wb.sheets.some(sheet =>
      sheet.rows.length > 10_000 || sheet.rows.some(row => row.length > 100))) {
      throw new ApiError(422, "XLSX export supports up to 20 sheets, 10,000 rows and 100 columns per sheet.");
    }
    const buffer = await writeSpreadsheet(wb.sheets);
    return {
      buffer,
      mediaType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileName: `${safeStem}.xlsx`,
    };
  }

  if (req.format === "csv") {
    const wb = parseWorkbookFromCode(req.content, "xlsx");
    const csv = serializeSheetToCsv(wb.sheets[0]?.rows ?? []);
    return {
      buffer: Buffer.from(csv, "utf8"),
      mediaType: "text/csv; charset=utf-8",
      fileName: `${safeStem}.csv`,
    };
  }

  if (req.format === "docx") {
    const buffer = await exportWord(req.title, req.content);
    return {
      buffer,
      mediaType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileName: `${safeStem}.docx`,
    };
  }

  if (req.format === "pdf") {
    const buffer = buildPdfBufferFromMarkdown(req.title, req.content);
    return {
      buffer,
      mediaType: "application/pdf",
      fileName: `${safeStem}.pdf`,
    };
  }

  if (req.format === "pptx") {
    const deck = parseSlideDeckFromCode(req.content);
    if (deck.slides.length > 60) throw new ApiError(422, "PPTX export supports up to 60 slides.");
    const baseTheme = deck.theme === "modern_teal" ? "corporate" : deck.theme === "executive_gold" ? "dark" : deck.theme;
    const baseSlides = deck.slides.map(s => ({
      ...s,
      layout: (s.layout === "title" || s.layout === "two_column" ? s.layout : "content") as "title" | "content" | "two_column",
    }));
    const buffer = await renderSlides(await buildPptxBufferFromSlides(baseSlides, baseTheme), deck);
    return {
      buffer,
      mediaType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      fileName: `${safeStem}.pptx`,
    };
  }

  const events = parseIcsEvents(req.content);
  const buffer = buildIcsCalendarBuffer(
    req.title,
    events.length > 0
      ? events
      : [{ summary: req.title, start: new Date().toISOString().slice(0, 10) }]
  );
  return {
    buffer,
    mediaType: "text/calendar; charset=utf-8",
    fileName: `${safeStem}.ics`,
  };
}
