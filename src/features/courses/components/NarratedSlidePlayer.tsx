import { useEffect, useState, useMemo } from "react";
import { parseSlideDeckFromCode, sceneForSlide, toSvg, exportArtifactBinaryApi } from "@/features/artifacts";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseStudioItem, CrossDocCitation } from "../schemas";
import { CourseCitationMarkdown } from "./CourseCitationMarkdown";
import { primary, soft } from "./NotebookDialog";
export function NarratedSlidePlayer({
  item,
  code,
  inspect,
  edit,
}: {
  item: CourseStudioItem;
  code: string;
  inspect: (c: CrossDocCitation) => void;
  edit: () => void;
}) {
  const { locale, t } = useApp(),
    [index, seek] = useState(0),
    [playing, play] = useState(false),
    [error, report] = useState("");
  const deck = useMemo(() => parseSlideDeckFromCode(code), [code]);
  const slide = deck.slides[index] || deck.slides[0],
    caption = slide.notes || slide.title;
  const svg = toSvg(sceneForSlide(slide, deck.theme));
  useEffect(() => {
    if (!playing) return;
    let live = true,
      audio: HTMLAudioElement | undefined,
      url = "",
      speaking = false;
    const controller = new AbortController();
    const next = () => {
      if (live) {
        const pos = deck.slides.findIndex((v, i) => i > index && !v.hidden);
        if (pos >= 0) seek(pos);
        else play(false);
      }
    };
    function browser() {
      if (!live) return;
      if (!window.speechSynthesis) {
        report(t("nbNoSpeech"));
        play(false);
        return;
      }
      const utter = new SpeechSynthesisUtterance(caption.replace(/\[\d+\]/g, ""));
      utter.lang = locale === "vi" ? "vi-VN" : "en-US";
      utter.onend = next;
      utter.onerror = () => {
        if (live) {
          report(t("nbNoSpeech"));
          play(false);
        }
      };
      speaking = true;
      window.speechSynthesis.speak(utter);
    }
    async function start() {
      if (item.payload.code !== code) return browser();
      try {
        const res = await fetch("/api/courses/" + item.courseId + "/studio/" + item.id + "/narrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ index }),
          signal: controller.signal,
        });
        if (!res.ok || res.status === 204) return browser();
        const blob = await res.blob();
        if (!live) return;
        url = URL.createObjectURL(blob);
        audio = new Audio(url);
        audio.onended = next;
        await audio.play();
      } catch {
        browser();
      }
    }
    void start();
    return () => {
      live = false;
      controller.abort();
      audio?.pause();
      if (url) URL.revokeObjectURL(url);
      if (speaking) window.speechSynthesis.cancel();
    };
  }, [index, caption, playing, locale, t, code, item, deck]);
  async function download() {
    try {
      const blob = await exportArtifactBinaryApi({ format: "pptx", title: item.title, fileName: item.title, content: code });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = item.title + ".pptx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } catch (e) {
      report(String(e));
    }
  }
  return (
    <div className="space-y-2 text-xs">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="w-full rounded-lg" alt={slide.title} src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)} />
      <div className="flex flex-wrap items-center gap-2">
        <button className={primary} onClick={() => play(!playing)}>
          {playing ? "Ⅱ" : "▶"} {t("nbNarrate")}
        </button>
        <input
          type="range"
          className="min-w-16 flex-1"
          min={0}
          max={deck.slides.length - 1}
          value={index}
          onChange={(e) => seek(+e.target.value)}
        />
        {index + 1}/{deck.slides.length}
        <button className={soft} onClick={edit}>
          {t("nbEdit2")}
        </button>
        <button className={soft} onClick={download}>
          .pptx
        </button>
      </div>
      <CourseCitationMarkdown content={caption} citations={item.citations} onInspectCitation={inspect} />
      {error}
    </div>
  );
}
