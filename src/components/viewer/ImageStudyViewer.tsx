import { useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { AttachmentPanel, type AttachmentProps } from "./AttachmentPanel";
export default function ImageStudyViewer(props: AttachmentProps) {
  const { t } = useApp(),
    doc = props.document;
  const [zoom, scale] = useState(100),
    [angle, rotate] = useState(0),
    [x, panX] = useState(0),
    [y, panY] = useState(0);
  const drag = useRef<number[] | null>(null);
  return (
    <section className="h-full overflow-auto">
      <div className="flex items-center justify-center gap-4 p-2 text-sm">
        <button onClick={() => scale(Math.max(25, zoom - 25))}>−</button>
        {zoom}%<button onClick={() => scale(Math.min(400, zoom + 25))}>＋</button>
        <button title={t("uvRotate")} onClick={() => rotate(angle + 90)}>
          ↻
        </button>
        <button
          onClick={() => {
            scale(100);
            rotate(0);
            panX(0);
            panY(0);
          }}
        >
          {t("uvFit")}
        </button>
      </div>
      <div
        className="grid h-[55%] touch-none place-items-center overflow-hidden bg-black/5 cursor-grab"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = [e.clientX - x, e.clientY - y];
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            panX(e.clientX - drag.current[0]);
            panY(e.clientY - drag.current[1]);
          }
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          draggable={false}
          alt={doc.title}
          src={"/api/documents/" + doc.id + "/file"}
          className="h-full min-h-0 w-full object-contain"
          style={{ transform: "translate(" + x + "px," + y + "px) scale(" + zoom / 100 + ") rotate(" + angle + "deg)" }}
        />
      </div>
      <AttachmentPanel {...props} />
    </section>
  );
}
