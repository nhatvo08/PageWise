import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { JsonCanvasData, JsonCanvasNode } from "@/contracts";
import {
  exportCanvasToDrawioXml, getCollapsedHiddenNodeIds, getPanViewport,
  getWorldViewport, importDrawioXmlAutoAsync, mergeDrawio,
} from "@/features/notes";
import { jsonCanvasDataSchema } from "@/features/notes/server";

const node: JsonCanvasNode = { id: "n", type: "text", x: 0, y: 0, width: 25, height: 28, text: "Đầu" };
const page: JsonCanvasData = {
  nodes: [node, { ...node, id: "m", pwLayerId: "hidden", pwLocked: true, x: 60, text: "Cuối" }],
  edges: [{ id: "e", fromNode: "n", toNode: "m", pwLayerId: "hidden", fromEnd: "arrow", toEnd: "none" }],
  pwLayers: [
    { id: "layer_default", name: "Chính", order: 0, visible: true, locked: false },
    { id: "hidden", name: "A & B", order: 1, visible: false, locked: true, opacity: 0.6 },
  ],
};
describe("Editable draw.io round trips", () => {
  it("preserves layer membership, visibility, lock, opacity and arrows on every page", async () => {
    const xml = exportCanvasToDrawioXml({
      ...page, pwPages: [{ id: "p2", title: "Copy", nodes: page.nodes, edges: page.edges, layers: page.pwLayers }],
    });
    const { data } = await importDrawioXmlAutoAsync(xml);
    expect(jsonCanvasDataSchema.safeParse(data).success).toBe(true);
    const hidden = data.pwLayers![1];
    expect(hidden).toMatchObject({ name: "A & B", visible: false, locked: true, opacity: 0.6 });
    expect(data.nodes[1]).toMatchObject({ pwLocked: true, text: "Cuối", pwLayerId: hidden.id });
    expect(data.edges[0]).toMatchObject({ pwLayerId: hidden.id, fromEnd: "arrow", toEnd: "none" });
    expect(data.pwPages![0].layers).toEqual(data.pwLayers);
    expect(data.pwPages![0].nodes[0]).toMatchObject({ width: 25, height: 28 });
  });
  it("keeps hand-drawn paths and standalone lines as editable geometry", async () => {
    const xml = exportCanvasToDrawioXml({ edges: [], nodes: [
      { ...node, pwKind: "freehand", pwPathPoints: [{x:2,y:1},{x:10,y:14},{x:20,y:0}] },
      { ...node, id: "l", pwKind: "line", pwEndArrow: "diamond", pwPathPoints: [{x:2,y:1},{x:20,y:0}] },
    ] });
    const { data } = await importDrawioXmlAutoAsync(xml);
    expect(data.nodes[0].pwPathPoints).toHaveLength(3);
    expect(data.nodes[0].pwKind).toBe("freehand");
    expect(data.nodes[1]).toMatchObject({ pwKind: "line", pwEndArrow: "diamond" });
    expect(data.nodes[1].x + data.nodes[1].pwPathPoints![1].x).toBe(20);
  });
  it("resolves nested vertices and waypoints when a layer appears after its contents", async () => {
    const xml = `<mxGraphModel><root><mxCell id="0"/>
      <mxCell id="a" parent="g" vertex="1"><mxGeometry width="25" height="28"/></mxCell>
      <mxCell id="g" parent="L" vertex="1" style="container=1;"><mxGeometry x="20" y="30"/></mxCell>
      <mxCell id="e" edge="1" parent="g" source="g" target="a"><mxGeometry><Array as="points"><mxPoint x="0" y="3"/></Array></mxGeometry></mxCell>
      <mxCell id="L" parent="0" value="L" visible="0"/></root></mxGraphModel>`;
    const { data } = await importDrawioXmlAutoAsync(xml);
    expect(data.nodes[0]).toMatchObject({ x:20, y:30, pwLayerId: data.pwLayers![0].id, pwParentId: data.nodes[1].id });
    expect(data.edges[0].pwWaypoints).toEqual([{ x: 20, y: 33 }]);
    expect(data.pwLayers![0].visible).toBe(false);
  });
  it("loads mixed compression without losing pages or interpreting dollar sequences", async () => {
    const body = '<mxGraphModel><root><mxCell id="2" vertex="1" value="$&amp;"/></root></mxGraphModel>';
    const compressed = deflateRawSync(encodeURIComponent(body)).toString("base64");
    const xml = `<mxfile><diagram>${body}</diagram><diagram>${compressed}</diagram></mxfile>`;
    const { data } = await importDrawioXmlAutoAsync(xml);
    expect(data.pwPages![0].nodes[0].text).toBe("$&");
    await expect(importDrawioXmlAutoAsync(xml.replace(compressed, "!!!"))).rejects.toThrow();
  });
  it("appends multiple pages without overwriting the original diagram", () => {
    const imported = { ...page, pwPages: [{ id:"p2", title:"Side", nodes:[], edges:[] }] };
    const merged = mergeDrawio(page, imported, "dio");
    expect(merged.nodes).toEqual(page.nodes);
    expect(merged.pwPages).toHaveLength(2);
    expect(merged.pwActivePageId).toBe(merged.pwPages![0].id);
    expect(page.pwPages).toBeUndefined();
  });
  it("remaps incoming layer IDs in the active secondary page only", () => {
    const current = { ...page, pwPages: [{ id:"p2", title:"Side", nodes:[], edges:[] }], pwActivePageId:"p2" };
    const merged = mergeDrawio(current, page, "dio");
    expect(merged.pwPages![0].nodes[1].pwLayerId).toBe("dio_layer_1");
    expect(merged.pwPages![0].edges[0].pwLayerId).toBe("dio_layer_1");
    expect(merged.pwPages![0].layers![2].visible).toBe(false);
    expect(merged.nodes).toBe(page.nodes);
  });
});

describe("Large canvases", () => {
  it("does not hide unrelated siblings of nested collapsed containers", () => {
    const data = Array.from({length:2000}, (_, i) => ({...node, type:"group" as const, id:String(i),
      pwParentId: i && i < 1999 ? String(i-1) : undefined, pwCollapsed: i % 4 === 0 }));
    const hidden = getCollapsedHiddenNodeIds(data);
    expect(hidden.size).toBe(1998);
    expect(hidden.has("1999")).toBe(false);
  });
  it("amortizes culling during a pan without clipping the viewport", () => {
    const size = { width: 1400, height: 810 };
    for (const zoom of [0.05, 0.35, 1, 1.45, 4]) {
      const windows = new Set<string>();
      for (let i = -400; i < 400; i++) {
        const cam = {x:i,y:-i,zoom};
        const outer = getPanViewport(cam,size);
        const inner = getWorldViewport(cam,size,0);
        if (inner.x < outer.x || inner.y < outer.y || inner.x + inner.width > outer.x + outer.width ||
          inner.y + inner.height > outer.y + outer.height) throw Error("clipped");
        windows.add(JSON.stringify(outer));
      }
      expect(windows.size).toBeLessThan(12);
    }
  });
});
