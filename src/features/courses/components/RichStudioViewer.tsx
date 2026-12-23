import { useState } from "react";
import { ArtifactSlideEditor, ArtifactSpreadsheetEditor, ArtifactVisualCanvas, ArtifactPreviewBody } from "@/features/artifacts";
import { useApp } from "@/components/providers/AppProvider";
import { updateCourseStudioItemApi } from "../api";
import type { CourseStudioItem, CrossDocCitation } from "../schemas";
import { NarratedSlidePlayer } from "./NarratedSlidePlayer";
import { primary, soft } from "./NotebookDialog";
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export default function RichStudioViewer({ item, inspect }: { item: CourseStudioItem; inspect: (c: CrossDocCitation) => void }) {
  const { locale, t } = useApp(),
    [code, change] = useState(String(item.payload.code)),
    [narrate, toggle] = useState(item.kind === "slide_overview"),
    [msg, report] = useState("");
  const props = { title: item.title, locale, code, onChangeCode: change };
  if (narrate) return <NarratedSlidePlayer {...{ code, item, inspect }} edit={() => toggle(false)} />;
  async function save() {
    try {
      await updateCourseStudioItemApi(item.courseId, item.id, { artifactCode: code });
      window.dispatchEvent(new Event("pw-studio"));
      report(t("nbSaved2"));
    } catch (e) {
      report(String(e));
    }
  }
  async function png() {
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(code);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) download(blob, item.title + ".png");
    });
  }
  if (item.kind === "interactive_report")
    return (
      <div className="h-[60vh]">
        <ArtifactPreviewBody
          strictCsp
          locale={locale}
          code={code}
          artifact={{
            id: item.id,
            artifactKey: item.id,
            title: item.title,
            code,
            codeLang: "html",
            kind: "html",
            source: "ai",
            version: 1,
            totalVersions: 1,
          }}
        />
      </div>
    );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 text-xs">
        <button className={primary} onClick={save}>
          {t("nbStore")}
        </button>
        {item.kind === "slide_overview" && (
          <button className={soft} onClick={() => toggle(true)}>
            {t("nbNarrate")}
          </button>
        )}
        {item.kind === "infographic" && (
          <>
            <button className={soft} onClick={() => download(new Blob([code], { type: "image/svg+xml" }), item.title + ".svg")}>
              SVG
            </button>
            <button className={soft} onClick={() => png().catch((e) => report(String(e)))}>
              PNG
            </button>
          </>
        )}
        {msg}
      </div>
      <div className="h-[60vh] min-h-96 overflow-auto">
        <div className="h-full min-w-[640px]">
          {item.kind === "data_table" ? (
            <ArtifactSpreadsheetEditor {...props} kind="xlsx" />
          ) : item.kind === "infographic" ? (
            <ArtifactVisualCanvas {...props} kind="svg" />
          ) : (
            <ArtifactSlideEditor {...props} />
          )}
        </div>
      </div>
    </div>
  );
}
