"use client";

import { Download, FileCode2, Trash2 } from "lucide-react";
import type { CustomLibraryStencil } from "./engine/custom-stencils";
import {
  CanvasStencilSvg, serializeShapePackToJson, serializeShapePackToMxLibrary,
  type ShapePackFile,
} from "./shapes";

const PACK_PAGE_SIZE = 36;

function triggerDownload(fileName: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface LibraryPacksProps {
  customPacks: ShapePackFile[];
  visibleLimit: Record<string, number>;
  locale: "vi" | "en";
  handleRemoveCustomPack: (packId: string) => Promise<void>;
  onInsertCustomStencil: ((stencil: CustomLibraryStencil) => void) | undefined;
  handleRemoveShape: (packId: string, shapeId: string) => Promise<void>;
  setVisibleLimit: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}

export function LibraryPacks({
  customPacks, visibleLimit, locale, handleRemoveCustomPack, onInsertCustomStencil,
  handleRemoveShape, setVisibleLimit,
}: LibraryPacksProps) {
  return (
    <>
      {customPacks.map((pack) => {
        const limit = visibleLimit[pack.id] ?? PACK_PAGE_SIZE;
        const shown = pack.shapes.slice(0, limit);
        return (
          <div
            key={pack.id}
            className="space-y-1 border-t pt-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[9.5px] font-semibold">
                {pack.name} ({pack.shapes.length})
              </span>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      `${pack.id}.mxlibrary.xml`,
                      serializeShapePackToMxLibrary(pack),
                      "application/xml"
                    )
                  }
                  title={
                    locale === "vi"
                      ? "Xuất Draw.io .xml (<mxlibrary>)"
                      : "Export Draw.io .xml (<mxlibrary>)"
                  }
                  className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <FileCode2 className="h-2.5 w-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      `${pack.id}.shape-pack.json`,
                      serializeShapePackToJson(pack),
                      "application/json"
                    )
                  }
                  title={locale === "vi" ? "Xuất PageWise Pack JSON" : "Export PageWise Pack JSON"}
                  className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Download className="h-2.5 w-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemoveCustomPack(pack.id)}
                  title={locale === "vi" ? "Xóa pack" : "Delete pack"}
                  className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {shown.map((st) => {
                const label = locale === "vi" ? st.labelVi : st.labelEn;
                return (
                  <div key={st.id} className="group/st relative">
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/x-pw-shape", st.id);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() =>
                        onInsertCustomStencil?.({
                          id: st.id,
                          shapeId: st.id,
                          packId: pack.id,
                          name: label,
                          viewBox: st.viewBox,
                          primitives: st.primitives,
                          svgBody: st.svgBody,
                          colorMode: st.colorMode,
                          anchors: st.anchors,
                          textBox: st.textBox,
                          keepAspect: st.keepAspect,
                          width: st.defaultW,
                          height: st.defaultH,
                        })
                      }
                      title={label}
                      className="flex w-full flex-col items-center gap-0.5 rounded-lg border p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-elevated)",
                      }}
                    >
                      <CanvasStencilSvg
                        primitives={st.primitives}
                        svgBody={st.svgBody}
                        colorMode={st.colorMode}
                        viewBox={st.viewBox}
                        fill="var(--bg-primary)"
                        stroke="var(--text-secondary)"
                        strokeWidth={2}
                        keepAspect={st.keepAspect ?? true}
                        className="h-6 w-6"
                      />
                      <span className="w-full truncate text-center text-[8.5px]">
                        {label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleRemoveShape(pack.id, st.id);
                      }}
                      title={locale === "vi" ? "Xóa khối" : "Delete shape"}
                      className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full border group-hover/st:flex cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        color: "var(--danger)",
                      }}
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {pack.shapes.length > shown.length && (
              <button
                type="button"
                onClick={() =>
                  setVisibleLimit((prev) => ({
                    ...prev,
                    [pack.id]: limit + PACK_PAGE_SIZE,
                  }))
                }
                className="w-full rounded border py-0.5 text-[9.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                {locale === "vi"
                  ? `Xem thêm (${pack.shapes.length - shown.length} khối)`
                  : `Show more (${pack.shapes.length - shown.length} left)`}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
