"use client";

import { useRef, useState } from "react";
import {
  BookOpenCheck, Captions, ExternalLink, FileVideo, Info, ListChecks, Loader2,
  PanelTopClose, Play, Radio, Repeat2, Sparkles, StickyNote, TvMinimalPlay,
} from "lucide-react";
import { formatTimestamp } from "@/lib/adapters/subtitles";
import styles from "./VideoStudy.module.css";
import { useApp } from "@/components/providers/AppProvider";
import { documentViewerRegistry } from "@/core";
import { MarkdownViewer, type MarkdownViewerProps } from "./MarkdownViewer";
import { VideoPractice } from "./VideoPractice";
import { VideoTutor } from "./VideoTutor";
import { useVideoPlayback } from "./useVideoPlayback";

interface Props extends MarkdownViewerProps {
  videoId: string;
  tags: string[];
  onQuizUnit?: (unit: number) => void;
}

function VideoStudyViewer({ videoId, tags, onQuizUnit, ...props }: Props) {
  const { t } = useApp();
  const { currentUnit = 1, sections, navigationRequest, onAskTutor } = props;
  const {
    container, transcript, open, setOpen, ready, retryAt, buffering, position, follow, setFollow, mode, setMode,
    practice, setPractice, playbackNav, seek, pause, timeline, localFile, switchSource, failure, recovering,
    standardEmbed, changeEmbed,
  } = useVideoPlayback(videoId, props);
  const [tutor, setTutor] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const start = timeline[currentUnit - 1]?.start ?? 0;
  const playFrom = retryAt ?? start;
  const sourceTime = () => retryAt ?? (open && position.current > 0 ? position.current : start);
  const externalLink = (time: number) => "https://www.youtube.com/watch?v=" + videoId + "&t=" + Math.floor(time) + "s";
  const chaptersOnly = tags.includes("youtube-chapters");
  const status = chaptersOnly ? "videoChapters"
    : tags.includes("speech-to-text") ? "videoSpeechSource" : tags.includes("gemini-video") ? "videoSummary"
    : tags.includes("auto-captions") ? "videoAutoCaption" : tags.includes("youtube-panel") ? "videoPanelSource" : null;
  const section = sections[(practice ?? currentUnit) - 1] ?? sections[0];
  const action = "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-accent-soft hover:text-accent";
  const showTranscript = () => { setPractice(null); setTutor(false); };
  const localButton = (
    <button type="button" className={action} title={t("videoLocalHint")} aria-label={t("videoLocal")}
      onClick={() => picker.current?.click()}>
      <FileVideo size={15}/><span className={open ? "hidden @[35rem]/study:inline" : ""}>{t("videoLocal")}</span>
    </button>
  );

  return (
    <div className={styles.frame}>
      <div className={styles.layout}>
        <input ref={picker} type="file" hidden accept="video/*" aria-label={t("videoLocal")} onChange={e => {
          const file = e.target.files?.[0];
          if (file) switchSource(file, sourceTime());
          e.target.value = "";
        }}/>
        {open ? (
          <div className={styles.player}>
            {!ready && <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm">
              <Loader2 className="animate-spin" size={18} />{t("videoLoading")}
            </div>}
            <div className="absolute inset-0" ref={container} />
          </div>
        ) : (
          <div className={styles.poster}>
            {retryAt !== null && <p role="alert" className="w-full text-center text-xs leading-relaxed text-text-secondary">
              {failure === -1 ? t("videoLocalError") : failure === 5 ? t("videoFailure") : t("videoUnavailable")}
              {failure === 5 && " (5)"}
            </p>}
            <button type="button" onClick={() => seek(playFrom)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground">
              <Play size={14} fill="currentColor" />{t(retryAt !== null ? "videoRetry" : "videoStart")} {formatTimestamp(playFrom)}
            </button>
            {failure === 5 && retryAt !== null &&
              <button type="button" className={action} onClick={() => changeEmbed(playFrom)}>
                <TvMinimalPlay size={15}/>{t(standardEmbed ? "videoPrivateEmbed" : "videoStandardEmbed")}
              </button>}
            {retryAt !== null && playFrom > 0 &&
              <button type="button" className={action} onClick={() => seek(0)}>{t("videoRestart")}</button>}
            {localButton}
          </div>
        )}
        {open && (recovering || buffering) && <p role="status" className="flex items-center gap-2 bg-accent-soft px-3 py-2 text-xs text-accent">
          <Loader2 size={14} className="shrink-0 animate-spin" />
          {recovering ? t("videoRecovering") + " " + formatTimestamp(position.current) : t("videoBuffering")}
          {!localFile && <button type="button" className="ml-auto cursor-pointer text-right font-medium underline"
            onClick={() => changeEmbed(sourceTime())}>{t(standardEmbed ? "videoPrivateEmbed" : "videoStandardEmbed")}</button>}
        </p>}
        <div className={styles.controls}>
          {open && <>
            <button type="button" className={action} aria-label={t("videoHide")} title={t("videoHide")}
              onClick={() => setOpen(false)}><PanelTopClose size={16}/></button>
            <label className="flex items-center gap-1.5 rounded-lg px-1 text-xs text-text-secondary">
              <Repeat2 size={14} className="shrink-0" />
              <select aria-label={t("videoPlayback")} className="cursor-pointer bg-bg-secondary py-2"
                value={mode} onChange={e => {
                  const next = e.target.value as typeof mode;
                  setMode(next);
                  if (next === "repeat") seek(start);
                }}>
                <option value="continuous">{t("videoContinuous")}</option>
                <option value="pause">{t("videoPause")}</option>
                <option value="repeat">{t("videoRepeat")}</option>
              </select>
            </label>
          </>}
          <span className="ml-auto flex items-center gap-1 px-1 text-xs tabular-nums text-text-secondary">
            {status && !chaptersOnly && <span title={t(status)} aria-label={t(status)} role="img"><Info size={14}/></span>}
            <span className="hidden @[30rem]/study:inline">{t("videoSection")}</span> {currentUnit}/{sections.length}
          </span>
          {open && localButton}
          {localFile && <button type="button" className={action} onClick={() => switchSource(null, sourceTime())}
            title={localFile.name}><TvMinimalPlay size={15}/>{t("videoSwitch")}</button>}
          <a className={action} target="_blank" rel="noopener noreferrer" href={externalLink(playFrom)}
            onClick={e => { e.currentTarget.href = externalLink(sourceTime()); pause(); }}
            title={t("videoOpen")} aria-label={t("videoOpen")}><ExternalLink size={15}/></a>
        </div>
        {chaptersOnly && <p className="px-3 py-2 text-xs text-text-secondary">{t("videoChapters")}{" "}
          <a href={"/library?upload=1&video=" + videoId} className="text-accent underline">{t("videoReimport")}</a>
        </p>}
        <div className={styles.tools} role="group" aria-label={t("videoStudyTools")}>
          <button type="button" className={action} aria-pressed={practice === null && !tutor} onClick={showTranscript}>
            <Captions size={16}/>{t(chaptersOnly ? "videoChapterList" : tags.includes("gemini-video") ? "videoNotes" : "videoTranscript")}
          </button>
          {!chaptersOnly && <>
            {onAskTutor && <button type="button" className={action} aria-pressed={tutor}
              onClick={() => { pause(); setPractice(null); setTutor(!tutor); }}>
              <Sparkles size={16} className="text-accent"/>{t("videoAiTitle")}
            </button>}
            <button type="button" className={action} aria-pressed={practice !== null}
              onClick={() => { pause(); setTutor(false); setPractice(practice === null ? currentUnit : null); }}>
              <BookOpenCheck size={16}/>{t("videoPractice")}
            </button>
            {onQuizUnit && <button type="button" className={action} title={t("videoQuiz")} aria-label={t("videoQuiz")}
              onClick={() => { pause(); onQuizUnit(currentUnit); }}>
              <ListChecks size={16}/><span className="hidden @[32rem]/study:inline">{t("videoQuiz")}</span>
            </button>}
            {props.onQuickNoteForUnit && <button type="button" className={action} title={t("videoNote")} aria-label={t("videoNote")}
              onClick={() => { pause(); props.onQuickNoteForUnit?.(currentUnit); }}>
              <StickyNote size={16}/><span className="hidden @[38rem]/study:inline">{t("videoNote")}</span>
            </button>}
          </>}
          {open && practice === null && !tutor && <button type="button" aria-pressed={follow}
            title={t(follow ? "videoSync" : "videoFollowOff")} aria-label={t(follow ? "videoSync" : "videoFollowOff")}
            className={action + " ml-auto"} onClick={() => setFollow(!follow)}>
            <Radio size={16}/><span className="hidden @[44rem]/study:inline">{t(follow ? "videoSync" : "videoFollowOff")}</span>
          </button>}
        </div>
        <div className={styles.panel}>
          {onAskTutor && section && <div hidden={!tutor} className="min-h-0 flex-1">
            <VideoTutor unit={currentUnit} range={section.unitLabel}
              ask={(prompt, unit, scope) => { pause(); onAskTutor(prompt, unit, scope); }}/>
          </div>}
          {section && <div hidden={practice === null} className="min-h-0 flex-1">
            <VideoPractice key={section.unitIndex} section={section} title={props.documentTitle}
              close={showTranscript} replay={() => seek(timeline[section.unitIndex - 1].start)}
              feedback={onAskTutor && (response => {
                pause();
                onAskTutor("[" + section.unitLabel + "] " + t("videoAiFeedbackPrompt") + "\n" + response, section.unitIndex, "unit");
              })}
              create={props.onCreateFlashcard && ((front, back, unit) => {
                pause();
                props.onCreateFlashcard?.(front, back, unit);
              })} />
          </div>}
          <div ref={transcript} hidden={practice !== null || tutor} className="min-h-0 flex-1"
            onWheel={() => open && setFollow(false)} onTouchMove={() => open && setFollow(false)}>
            <MarkdownViewer {...props} navigationRequest={playbackNav ?? navigationRequest}
              onSeek={seek} trackingDisabled={open && follow} />
          </div>
        </div>
      </div>
    </div>
  );
}

const id = "youtube-study";
if (!documentViewerRegistry.has(id)) {
  documentViewerRegistry.register({ id, label: "YouTube", supportedTypes: ["md"], component: VideoStudyViewer });
}
export const YouTubeViewer = documentViewerRegistry.require(id).component as typeof VideoStudyViewer;
