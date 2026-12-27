"use client";

import type { ComponentProps, RefObject } from "react";
import {
  BookOpenCheck, Captions, ExternalLink, FileVideo, Info, ListChecks, Loader2,
  PanelTopClose, Play, Radio, Repeat2, Sparkles, StickyNote, TvMinimalPlay,
} from "lucide-react";
import { formatTimestamp } from "@/lib/adapters/subtitles";
import type { TranslationKey } from "@/lib/i18n/translations";
import styles from "./VideoStudy.module.css";
import { MarkdownViewer, type MarkdownViewerProps } from "./MarkdownViewer";
import { VideoPractice } from "./VideoPractice";
import { VideoTutor } from "./VideoTutor";
import type { PlaybackMode } from "./video-timeline";

const ACTION_CLASS =
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-accent-soft hover:text-accent";

function LocalVideoButton({
  open,
  picker,
  t,
}: {
  open: boolean;
  picker: RefObject<HTMLInputElement | null>;
  t: (k: TranslationKey) => string;
}) {
  return (
    <button
      type="button"
      className={ACTION_CLASS}
      title={t("videoLocalHint")}
      aria-label={t("videoLocal")}
      onClick={() => picker.current?.click()}
    >
      <FileVideo size={15} />
      <span className={open ? "hidden @[35rem]/study:inline" : ""}>{t("videoLocal")}</span>
    </button>
  );
}

export function VideoPlayerStage({
  open, ready, container, retryAt, failure, playFrom, standardEmbed,
  recovering, buffering, localFile, positionRef, picker, seek, changeEmbed, sourceTime, t,
}: {
  open: boolean;
  ready: boolean;
  container: RefObject<HTMLDivElement | null>;
  retryAt: number | null;
  failure: number | null;
  playFrom: number;
  standardEmbed: boolean;
  recovering: boolean;
  buffering: boolean;
  localFile: File | null;
  positionRef: RefObject<number>;
  picker: RefObject<HTMLInputElement | null>;
  seek: (time: number) => void;
  changeEmbed: (time: number) => void;
  sourceTime: () => number;
  t: (k: TranslationKey) => string;
}) {
  const failureKey: TranslationKey =
    failure === -1 ? "videoLocalError" : failure === 5 ? "videoFailure" : "videoUnavailable";
  const embedLabel = t(standardEmbed ? "videoPrivateEmbed" : "videoStandardEmbed");

  return (
    <>
      {open ? (
        <div className={styles.player}>
          {!ready && (
            <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm">
              <Loader2 className="animate-spin" size={18} />
              {t("videoLoading")}
            </div>
          )}
          <div className="absolute inset-0" ref={container} />
        </div>
      ) : (
        <div className={styles.poster}>
          {retryAt !== null && (
            <p role="alert" className="w-full text-center text-xs leading-relaxed text-text-secondary">
              {t(failureKey)}
              {failure === 5 && " (5)"}
            </p>
          )}
          <button
            type="button"
            onClick={() => seek(playFrom)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground"
          >
            <Play size={14} fill="currentColor" />
            {t(retryAt !== null ? "videoRetry" : "videoStart")} {formatTimestamp(playFrom)}
          </button>
          {failure === 5 && retryAt !== null && (
            <button type="button" className={ACTION_CLASS} onClick={() => changeEmbed(playFrom)}>
              <TvMinimalPlay size={15} />
              {embedLabel}
            </button>
          )}
          {retryAt !== null && playFrom > 0 && (
            <button type="button" className={ACTION_CLASS} onClick={() => seek(0)}>
              {t("videoRestart")}
            </button>
          )}
          <LocalVideoButton open={open} picker={picker} t={t} />
        </div>
      )}
      {open && (recovering || buffering) && (
        <p role="status" className="flex items-center gap-2 bg-accent-soft px-3 py-2 text-xs text-accent">
          <Loader2 size={14} className="shrink-0 animate-spin" />
          {recovering ? t("videoRecovering") + " " + formatTimestamp(positionRef.current) : t("videoBuffering")}
          {!localFile && (
            <button
              type="button"
              className="ml-auto cursor-pointer text-right font-medium underline"
              onClick={() => changeEmbed(sourceTime())}
            >
              {embedLabel}
            </button>
          )}
        </p>
      )}
    </>
  );
}

export function VideoControlsBar({
  open, setOpen, mode, setMode, seek, start, status, chaptersOnly,
  currentUnit, sectionCount, picker, localFile, switchSource, sourceTime, playFrom, externalLink, pause, t,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  mode: PlaybackMode;
  setMode: (m: PlaybackMode) => void;
  seek: (time: number) => void;
  start: number;
  status: TranslationKey | null;
  chaptersOnly: boolean;
  currentUnit: number;
  sectionCount: number;
  picker: RefObject<HTMLInputElement | null>;
  localFile: File | null;
  switchSource: (file: File | null, time: number) => void;
  sourceTime: () => number;
  playFrom: number;
  externalLink: (time: number) => string;
  pause: () => void;
  t: (k: TranslationKey) => string;
}) {
  return (
    <div className={styles.controls}>
      {open && (
        <>
          <button
            type="button"
            className={ACTION_CLASS}
            aria-label={t("videoHide")}
            title={t("videoHide")}
            onClick={() => setOpen(false)}
          >
            <PanelTopClose size={16} />
          </button>
          <label className="flex items-center gap-1.5 rounded-lg px-1 text-xs text-text-secondary">
            <Repeat2 size={14} className="shrink-0" />
            <select
              aria-label={t("videoPlayback")}
              className="cursor-pointer bg-bg-secondary py-2"
              value={mode}
              onChange={(e) => {
                const next = e.target.value as PlaybackMode;
                setMode(next);
                if (next === "repeat") seek(start);
              }}
            >
              <option value="continuous">{t("videoContinuous")}</option>
              <option value="pause">{t("videoPause")}</option>
              <option value="repeat">{t("videoRepeat")}</option>
            </select>
          </label>
        </>
      )}
      <span className="ml-auto flex items-center gap-1 px-1 text-xs tabular-nums text-text-secondary">
        {status && !chaptersOnly && (
          <span title={t(status)} aria-label={t(status)} role="img">
            <Info size={14} />
          </span>
        )}
        <span className="hidden @[30rem]/study:inline">{t("videoSection")}</span> {currentUnit}/{sectionCount}
      </span>
      {open && <LocalVideoButton open={open} picker={picker} t={t} />}
      {localFile && (
        <button
          type="button"
          className={ACTION_CLASS}
          onClick={() => switchSource(null, sourceTime())}
          title={localFile.name}
        >
          <TvMinimalPlay size={15} />
          {t("videoSwitch")}
        </button>
      )}
      <a
        className={ACTION_CLASS}
        target="_blank"
        rel="noopener noreferrer"
        href={externalLink(playFrom)}
        onClick={(e) => {
          e.currentTarget.href = externalLink(sourceTime());
          pause();
        }}
        title={t("videoOpen")}
        aria-label={t("videoOpen")}
      >
        <ExternalLink size={15} />
      </a>
    </div>
  );
}

export function VideoToolsBar({
  chaptersOnly, tags, practice, tutor, open, follow, currentUnit,
  showTranscript, setPractice, setTutor, setFollow, pause, onAskTutor, onQuizUnit, onQuickNoteForUnit, t,
}: {
  chaptersOnly: boolean;
  tags: string[];
  practice: number | null;
  tutor: boolean;
  open: boolean;
  follow: boolean;
  currentUnit: number;
  showTranscript: () => void;
  setPractice: (u: number | null) => void;
  setTutor: (v: boolean) => void;
  setFollow: (v: boolean) => void;
  pause: () => void;
  onAskTutor?: MarkdownViewerProps["onAskTutor"];
  onQuizUnit?: (unit: number) => void;
  onQuickNoteForUnit?: MarkdownViewerProps["onQuickNoteForUnit"];
  t: (k: TranslationKey) => string;
}) {
  const transcriptLabel: TranslationKey = chaptersOnly
    ? "videoChapterList"
    : tags.includes("gemini-video")
      ? "videoNotes"
      : "videoTranscript";
  const followKey: TranslationKey = follow ? "videoSync" : "videoFollowOff";

  return (
    <div className={styles.tools} role="group" aria-label={t("videoStudyTools")}>
      <button type="button" className={ACTION_CLASS} aria-pressed={practice === null && !tutor} onClick={showTranscript}>
        <Captions size={16} />
        {t(transcriptLabel)}
      </button>
      {!chaptersOnly && (
        <>
          {onAskTutor && (
            <button
              type="button"
              className={ACTION_CLASS}
              aria-pressed={tutor}
              onClick={() => {
                pause();
                setPractice(null);
                setTutor(!tutor);
              }}
            >
              <Sparkles size={16} className="text-accent" />
              {t("videoAiTitle")}
            </button>
          )}
          <button
            type="button"
            className={ACTION_CLASS}
            aria-pressed={practice !== null}
            onClick={() => {
              pause();
              setTutor(false);
              setPractice(practice === null ? currentUnit : null);
            }}
          >
            <BookOpenCheck size={16} />
            {t("videoPractice")}
          </button>
          {onQuizUnit && (
            <button
              type="button"
              className={ACTION_CLASS}
              title={t("videoQuiz")}
              aria-label={t("videoQuiz")}
              onClick={() => {
                pause();
                onQuizUnit(currentUnit);
              }}
            >
              <ListChecks size={16} />
              <span className="hidden @[32rem]/study:inline">{t("videoQuiz")}</span>
            </button>
          )}
          {onQuickNoteForUnit && (
            <button
              type="button"
              className={ACTION_CLASS}
              title={t("videoNote")}
              aria-label={t("videoNote")}
              onClick={() => {
                pause();
                onQuickNoteForUnit(currentUnit);
              }}
            >
              <StickyNote size={16} />
              <span className="hidden @[38rem]/study:inline">{t("videoNote")}</span>
            </button>
          )}
        </>
      )}
      {open && practice === null && !tutor && (
        <button
          type="button"
          aria-pressed={follow}
          title={t(followKey)}
          aria-label={t(followKey)}
          className={ACTION_CLASS + " ml-auto"}
          onClick={() => setFollow(!follow)}
        >
          <Radio size={16} />
          <span className="hidden @[44rem]/study:inline">{t(followKey)}</span>
        </button>
      )}
    </div>
  );
}

export function VideoStudyPanel({
  props, section, currentUnit, tutor, practice, open, follow,
  transcript, playbackNav, timeline, setFollow, showTranscript, seek, pause, t,
}: {
  props: MarkdownViewerProps;
  section: MarkdownViewerProps["sections"][number] | undefined;
  currentUnit: number;
  tutor: boolean;
  practice: number | null;
  open: boolean;
  follow: boolean;
  transcript: RefObject<HTMLDivElement | null>;
  playbackNav: MarkdownViewerProps["navigationRequest"];
  timeline: Array<{ start: number }>;
  setFollow: (v: boolean) => void;
  showTranscript: () => void;
  seek: (time: number) => void;
  pause: () => void;
  t: (k: TranslationKey) => string;
}) {
  const { navigationRequest, onAskTutor, documentTitle, onCreateFlashcard } = props;
  const feedbackHandler: ComponentProps<typeof VideoPractice>["feedback"] =
    onAskTutor && section
      ? (response) => {
          pause();
          onAskTutor("[" + section.unitLabel + "] " + t("videoAiFeedbackPrompt") + "\n" + response, section.unitIndex, "unit");
        }
      : undefined;
  const createCardHandler: ComponentProps<typeof VideoPractice>["create"] = onCreateFlashcard
    ? (front, back, unit) => {
        pause();
        onCreateFlashcard(front, back, unit);
      }
    : undefined;

  return (
    <div className={styles.panel}>
      {onAskTutor && section && (
        <div hidden={!tutor} className="min-h-0 flex-1">
          <VideoTutor
            unit={currentUnit}
            range={section.unitLabel}
            ask={(prompt, unit, scope) => {
              pause();
              onAskTutor(prompt, unit, scope);
            }}
          />
        </div>
      )}
      {section && (
        <div hidden={practice === null} className="min-h-0 flex-1">
          <VideoPractice
            key={section.unitIndex}
            section={section}
            title={documentTitle}
            close={showTranscript}
            replay={() => seek(timeline[section.unitIndex - 1].start)}
            feedback={feedbackHandler}
            create={createCardHandler}
          />
        </div>
      )}
      <div
        ref={transcript}
        hidden={practice !== null || tutor}
        className="min-h-0 flex-1"
        onWheel={() => open && setFollow(false)}
        onTouchMove={() => open && setFollow(false)}
      >
        <MarkdownViewer
          {...props}
          navigationRequest={playbackNav ?? navigationRequest}
          onSeek={seek}
          trackingDisabled={open && follow}
        />
      </div>
    </div>
  );
}
