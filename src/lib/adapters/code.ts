import { z } from "zod";
import { attachment } from "./attachment";
import type { DocumentAdapter } from "./types";
const lines = z.union([z.string(), z.array(z.string()).transform((v) => v.join(""))]);
const notebook = z.object({
  cells: z
    .array(
      z.object({
        cell_type: z.string(),
        source: lines,
        outputs: z
          .array(
            z.object({
              text: lines.optional(),
              data: z.object({ "text/plain": lines.optional() }).optional(),
              traceback: z.array(z.string()).optional(),
              evalue: z.string().optional(),
            }),
          )
          .optional(),
      }),
    )
    .min(1),
  metadata: z.object({ language_info: z.object({ name: z.string() }).optional() }).optional(),
});
export const codeAdapter: DocumentAdapter = {
  supportedTypes: ["code"],
  async parse(buffer, name) {
    const source = buffer.toString("utf8").replace(/^\uFEFF/, "");
    const ext = name.split(".").pop()?.toLowerCase();
    if (ext === "ipynb") {
      const book = notebook.parse(JSON.parse(source));
      return attachment(
        "code",
        name,
        buffer,
        book.cells.map((cell, i) => ({
          heading: "Cell " + (i + 1) + " · " + cell.cell_type,
          content: cell.source,
          notes: cell.outputs
            ?.map((o) => o.text ?? o.data?.["text/plain"] ?? o.traceback?.join("\n") ?? o.evalue)
            .filter(Boolean)
            .join("\n"),
        })),
        { language: book.metadata?.language_info?.name || "python", notebook: true },
      );
    }
    const rows = source.split(/\r?\n/);
    const parts = [];
    for (let i = 0; i < rows.length; i += 250)
      parts.push({ heading: i + 1 + "–" + Math.min(rows.length, i + 250), content: rows.slice(i, i + 250).join("\n") });
    const doc = attachment("code", name, buffer, parts, { language: ext });
    rows.forEach((line, i) => {
      const match =
        /^\s*(?:(?:export|default|async|public|private|static)\s+)*(?:function|class|def|fn|interface|type|func|struct|enum)\s+([\w$]+)/.exec(
          line,
        );
      if (match) doc.toc.push({ id: "line" + i, unitIndex: Math.floor(i / 250) + 1, title: match[1], level: 2, anchor: line.trim() });
    });
    doc.toc.sort((a, b) => a.unitIndex - b.unitIndex);
    return doc;
  },
};
