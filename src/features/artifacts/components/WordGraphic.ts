import { Extension, Mark, Node } from "@tiptap/core";
import { decodeBox, previewUrl, type Box } from "../office-graphic";
import { wordColor } from "../word-source";

function render(box: Box, doc: Document) {
  const figure = doc.createElement("figure");
  const img = doc.createElement("img");
  img.src = previewUrl(box.graphic);
  img.alt = box.graphic.kind === "image" ? box.graphic.alt : box.graphic.title;
  img.width = Math.round(box.w);
  img.height = Math.round(box.h);
  img.style.cssText =
    "max-width:100%;height:auto;margin:auto;display:block;aspect-ratio:" + box.w + "/" + box.h;
  figure.style.cssText = "margin:12pt auto;break-inside:avoid";
  figure.appendChild(img);
  return figure;
}

export const WordGraphic = Node.create({
  name: "officeGraphic",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ box: { default: null, rendered: false } }),
  parseHTML: () => [
    {
      tag: "figure[data-office]",
      getAttrs: el => {
        const box = decodeBox(el.getAttribute("data-office") ?? "");
        return box ? { box } : false;
      },
    },
  ],
  renderHTML: ({ node }) => ["figure", { "data-office": JSON.stringify(node.attrs.box) }],
  addNodeView: () => ({ node }) => ({ dom: render(node.attrs.box, document) }),
});

export function printGraphics(doc: Document) {
  for (const el of doc.querySelectorAll("figure[data-office]")) {
    const box = decodeBox(el.getAttribute("data-office") ?? "");
    if (box) el.replaceWith(render(box, doc));
  }
}

export const CellShade = Extension.create({
  name: "cellShade",
  addGlobalAttributes: () => [
    {
      types: ["tableCell", "tableHeader"],
      attributes: {
        shade: {
          default: null,
          parseHTML: el => wordColor(el.style.backgroundColor) ?? null,
          renderHTML: attrs => (attrs.shade ? { style: "background-color: " + attrs.shade } : {}),
        },
        valign: {
          default: null,
          parseHTML: el => {
            const v = el.style.verticalAlign;
            return v === "top" || v === "middle" || v === "bottom" ? v : null;
          },
          renderHTML: attrs => (attrs.valign ? { style: "vertical-align: " + attrs.valign } : {}),
        },
      },
    },
    {
      types: ["table"],
      attributes: {
        borderStyle: {
          default: "default",
          parseHTML: el => {
            const b = el.getAttribute("data-border");
            return b === "minimal" || b === "none" ? b : "default";
          },
          renderHTML: attrs =>
            attrs.borderStyle && attrs.borderStyle !== "default"
              ? { "data-border": attrs.borderStyle }
              : {},
        },
      },
    },
  ],
});

export const baselineMarks = ["sup", "sub"].map(tag =>
  Mark.create({
    name: tag,
    excludes: tag === "sup" ? "sub" : "sup",
    parseHTML: () => [{ tag }],
    renderHTML: () => [tag, 0],
  }),
);
