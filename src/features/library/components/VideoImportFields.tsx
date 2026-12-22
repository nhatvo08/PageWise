"use client";

import { useId, useState } from "react";
import { Info } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { VideoOptions } from "../schemas";

const field = "min-w-0 w-full rounded-lg border border-border-strong bg-bg-elevated px-2.5 py-2.5 text-[13px] font-normal focus:border-accent";

export function VideoImportFields({ value, onChange, text, onText, busy }: {
  value: VideoOptions;
  onChange: (value: VideoOptions) => void;
  text: string | null;
  onText: (text: string | null) => void;
  busy: boolean;
}) {
  const { t } = useApp();
  const hint = useId();
  const [draft, setDraft] = useState("");
  const [fileError, setFileError] = useState("");
  const mode = text !== null ? "manual" : value.videoMode ?? "auto";
  return (
    <fieldset disabled={busy} className="@container min-w-0 space-y-3 rounded-xl bg-bg-secondary p-3 text-xs sm:p-4">
      <legend className="sr-only">{t("videoMode")}</legend>
      <div className="grid gap-3 @2xl:grid-cols-2">
        <label className="min-w-0 space-y-1.5 font-medium">
          <span className="block">{t("videoTitle")}</span>
          <input className={field} placeholder={t("videoTitleHint")} maxLength={240}
            value={value.videoTitle ?? ""} onChange={e => onChange({ ...value, videoTitle: e.target.value })} />
        </label>
        <div className="flex min-w-0 flex-wrap gap-2">
          <label className="min-w-0 flex-[2_1_13rem] space-y-1.5 font-medium">
            <span className="block">{t("videoMode")}</span>
            <select className={field} aria-describedby={hint} value={mode}
              onChange={e => {
                const next = e.target.value as NonNullable<VideoOptions["videoMode"]> | "manual";
                if (text !== null) setDraft(text);
                onText(next === "manual" ? draft : null);
                onChange({ ...value, videoMode: next === "manual" ? "captions" : next });
              }}>
              <option value="auto">{t("videoAutoMode")}</option>
              <option value="free">{t("videoFree")}</option>
              <option value="speech">{t("videoSpeech")}</option>
              <option value="captions">{t("videoCaptions")}</option>
              <option value="manual">{t("videoManual")}</option>
              <option value="gemini">{t("videoAi")}</option>
            </select>
          </label>
          {mode === "captions" && (
            <label className="min-w-0 flex-[1_1_8rem] space-y-1.5 font-medium">
              <span className="block">{t("videoLanguage")}</span>
              <select className={field}
                value={value.captionLanguage ?? "auto"}
                onChange={e => onChange({ ...value, captionLanguage: e.target.value as VideoOptions["captionLanguage"] })}>
                <option value="auto">{t("videoAuto")}</option>
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </label>
          )}
        </div>
      </div>
      <p id={hint} className="flex items-start gap-2 leading-relaxed text-text-secondary">
        <Info size={14} className="mt-0.5 shrink-0 text-accent" />
        {t(mode === "manual" ? "videoPaste" : mode === "gemini" ? "videoAiHint" : mode === "speech" ? "videoSpeechHint"
          : mode === "free" ? "videoFreeHint" : mode === "auto" ? "videoAutoHint" : "videoHint")}
      </p>
      {text !== null && <>
        <input className="block w-full file:mr-2 file:rounded-lg file:bg-bg-elevated file:px-3 file:py-2 file:text-accent"
          aria-label={t("videoManual")} type="file" accept=".vtt,.srt,.txt" onChange={async e => {
            const file = e.target.files?.[0];
            if (!file) return;
            setFileError("");
            try {
              const content = file.size <= 2000000 ? await file.text() : null;
              if (content === null || content.length > 500000) {
                setFileError(t("importUrlPasteLimit"));
                onText("");
              } else onText(content);
            } catch {
              setFileError(t("importUrlUnsupported"));
              onText("");
            }
          }} />
        {fileError && <p className="text-danger" role="alert">{fileError}</p>}
        <textarea rows={5} className={field} required value={text} aria-label={t("videoPaste")}
          placeholder="00:00 …" onChange={e => { setFileError(""); onText(e.target.value); }} />
      </>}
    </fieldset>
  );
}
