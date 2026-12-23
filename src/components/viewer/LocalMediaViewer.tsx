import { apiFetch } from "@/shared/api/http-client";
import { useEffect, useRef, useState } from "react";
import { AttachmentPanel, type AttachmentProps } from "./AttachmentPanel";
function stamp(line: string) {
  const m = line.match(/\[?(\d{1,3}:\d\d(?::\d\d)?)\]?/);
  return m ? m[1].split(":").reduce((n, v) => n * 60 + Number(v), 0) : null;
}
export default function LocalMediaViewer(props: AttachmentProps) {
  const ref = useRef<HTMLMediaElement | null>(null),
    [time, setTime] = useState(0);
  const src = "/api/documents/" + props.document.id + "/file";
  useEffect(() => {
    const el = ref.current,
      seconds = stamp(props.navigationRequest?.snippet || "");
    if (!el || seconds === null) return;
    const jump = () => {
      el.currentTime = seconds;
    };
    if (el.readyState) jump();
    else el.addEventListener("loadedmetadata", jump);
    return () => el.removeEventListener("loadedmetadata", jump);
  }, [props.navigationRequest]);
  const player = {
    controls: true,
    src,
    onLoadedMetadata: () => {
      const duration = ref.current?.duration;
      if (duration && Number.isFinite(duration) && duration !== props.document.mediaMeta?.duration)
        void apiFetch("/api/documents/" + props.document.id, { method: "PATCH", body: { duration } }).catch(() => undefined);
    },
    onTimeUpdate: () => setTime(ref.current?.currentTime || 0),
    ref: (el: HTMLMediaElement | null) => {
      ref.current = el;
    },
    className: "w-full max-h-[45vh]",
  };
  return (
    <section className="h-full overflow-auto">
      <div className="sticky top-0 bg-[var(--bg-primary)] p-2">
        {props.document.fileType === "audio" ? <audio {...player} /> : <video {...player} />}
        <select
          defaultValue={1}
          onChange={(e) => {
            if (ref.current) ref.current.playbackRate = Number(e.target.value);
          }}
        >
          {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <AttachmentPanel {...props}>
        {(text) => {
          const lines = text.split("\n"),
            active = lines.findLastIndex((l) => (stamp(l) ?? Infinity) <= time);
          return lines.map((line, i) => (
            <button
              key={i}
              className={"block w-full rounded p-2 text-left " + (i === active ? "bg-[var(--accent)] text-white" : "hover:bg-black/5")}
              onClick={() => {
                if (ref.current) ref.current.currentTime = stamp(line) ?? time;
              }}
            >
              {line}
            </button>
          ));
        }}
      </AttachmentPanel>
    </section>
  );
}
