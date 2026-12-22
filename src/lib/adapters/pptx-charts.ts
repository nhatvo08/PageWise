import type JSZip from "jszip";
import type { XMLParser } from "fast-xml-parser";
import { toArray } from "./pptx-structure";
import type { SlideRelationship } from "./pptx-structure";

interface Point { "@_idx"?: string; v?: string }
interface Values {
  v?: string;
  strRef?: { strCache?: { pt?: Point | Point[] } };
  numRef?: { numCache?: { pt?: Point | Point[] } };
  strLit?: { pt?: Point | Point[] };
  numLit?: { pt?: Point | Point[] };
}
interface Series {
  tx?: Values;
  cat?: Values;
  val?: Values;
  xVal?: Values;
  yVal?: Values;
}

function points(values?: Values) {
  const cache = values?.strRef?.strCache ?? values?.numRef?.numCache ??
    values?.strLit ?? values?.numLit;
  const result = new Map<string, string>();
  for (const [i, point] of toArray(cache?.pt).entries()) {
    if (typeof point?.v === "string") result.set(point["@_idx"] ?? String(i), point.v.trim());
    if (result.size >= 200) break;
  }
  return result;
}

function chartLines(xml: string, parser: XMLParser) {
  const chart = parser.parse(xml)?.chartSpace?.chart;
  const lines: string[] = [];
  const title = chart?.title?.tx;
  const rich = toArray(title?.rich?.p).map(p =>
    toArray(p?.r).map(run => run?.t ?? "").join("")
  ).join(" ").trim();
  const heading = rich || points(title).get("0");
  if (heading) lines.push(heading);
  // A combination chart may have several chart types. Match sparse cached
  // points by idx, never by position or by evaluating workbook formulas.
  for (const [key, plots] of Object.entries(chart?.plotArea ?? {})) {
    if (!key.endsWith("Chart")) continue;
    for (const plot of toArray(plots as { ser?: Series[] })) {
      for (const series of toArray(plot?.ser)) {
        const name = series?.tx?.v || points(series?.tx).get("0");
        const labels = points(series?.cat ?? series?.xVal);
        const values = points(series?.val ?? series?.yVal);
        const pairs = Array.from(values, ([idx, value]) =>
          labels.get(idx) ? `${labels.get(idx)} = ${value}` : value
        );
        const line = [name, pairs.join(", ")].filter(Boolean).join(" — ");
        if (line) lines.push(line.slice(0, 4096));
        if (lines.length >= 32) return lines;
      }
    }
  }
  return lines;
}

interface ShapeTree {
  graphicFrame?: { graphic?: { graphicData?: { chart?: { "@_id"?: string } } } }[];
  grpSp?: ShapeTree[];
}

function chartIds(tree: ShapeTree, ids = new Set<string>()) {
  for (const frame of toArray(tree?.graphicFrame)) {
    const id = frame?.graphic?.graphicData?.chart?.["@_id"];
    if (id) ids.add(id);
  }
  for (const group of toArray(tree?.grpSp)) chartIds(group, ids);
  return ids;
}

export async function extractChartText(
  zip: JSZip, tree: ShapeTree, relationships: SlideRelationship[], parser: XMLParser
) {
  const lines: string[] = [];
  const refs = chartIds(tree);
  for (const { type, id, target } of relationships) {
    if (type !== "chart" || !refs.has(id) || !/^ppt\/charts\/[^/]+\.xml$/i.test(target)) continue;
    const part = zip.file(target);
    if (!part) continue;
    try {
      lines.push(...chartLines(await part.async("text"), parser));
      if (lines.length >= 64) break;
    } catch {
      // An unsupported chart must not discard the rest of the slide.
    }
  }
  return lines.slice(0, 64);
}
