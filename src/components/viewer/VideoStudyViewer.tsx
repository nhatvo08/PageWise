"use client";

import { useRef, useState } from "react";
import type { TranslationKey } from "@/lib/i18n/translations";
import styles from "./VideoStudy.module.css";
import { useApp } from "@/components/providers/AppProvider";
import { documentViewerRegistry } from "@/core";
import type { MarkdownViewerProps } from "./MarkdownViewer";
import { useVideoPlayback } from "./useVideoPlayback";
import {
  VideoControlsBar,
  VideoPlayerStage,
  VideoStudyPanel,
  VideoToolsBar,
} from "./VideoStudyViewerParts";

interface Props extends MarkdownViewerProps {
  videoId: string;
  tags: string[];
  onQuizUnit?: (unit: number) => void;
}

const TAG_STATUS_ENTRIES: ReadonlyArray<readonly [string, TranslationKey]> = [
  ["speech-to-text", "videoSpeechSource"],
  ["gemini-video", "videoSummary"],
  ["auto-captions", "videoAutoCaption"],
  ["youtube-panel", "videoPanelSource"],
];

function resolveVideoStatusKey(tags: string[], chaptersOnly: boolean): TranslationKey | null {
  if (chaptersOnly) return "videoChapters";
  const matched = TAG_STATUS_ENTRIES.find(([tag]) => tags.includes(tag));
  return matched ? matched[1] : null;
}

function VideoStudyViewer({ videoId, tags, onQuizUnit, ...props }: Props) {
  const { t } = useApp();
  const { currentUnit = 1, sections, onAskTutor, onQuickNoteForUnit } = props;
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
  const status = resolveVideoStatusKey(tags, chaptersOnly);
  const section = sections[(practice ?? currentUnit) - 1] ?? sections[0];
  const showTranscript = () => {
    setPractice(null);
    setTutor(false);
  };

  return (
    <div className={styles.frame}>
      <div className={styles.layout}>
        <input
          ref={picker}
          type="file"
          hidden
          accept="video/*"
          aria-label={t("videoLocal")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) switchSource(file, sourceTime());
            e.target.value = "";
          }}
        />
        <VideoPlayerStage
          open={open}
          ready={ready}
          container={container}
          retryAt={retryAt}
          failure={failure}
          playFrom={playFrom}
          standardEmbed={standardEmbed}
          recovering={recovering}
          buffering={buffering}
          localFile={localFile}
          positionRef={position}
          picker={picker}
          seek={seek}
          changeEmbed={changeEmbed}
          sourceTime={sourceTime}
          t={t}
        />
        <VideoControlsBar
          open={open}
          setOpen={setOpen}
          mode={mode}
          setMode={setMode}
          seek={seek}
          start={start}
          status={status}
          chaptersOnly={chaptersOnly}
          currentUnit={currentUnit}
          sectionCount={sections.length}
          picker={picker}
          localFile={localFile}
          switchSource={switchSource}
          sourceTime={sourceTime}
          playFrom={playFrom}
          externalLink={externalLink}
          pause={pause}
          t={t}
        />
        {chaptersOnly && (
          <p className="px-3 py-2 text-xs text-text-secondary">
            {t("videoChapters")}{" "}
            <a href={"/library?upload=1&video=" + videoId} className="text-accent underline">
              {t("videoReimport")}
            </a>
          </p>
        )}
        <VideoToolsBar
          chaptersOnly={chaptersOnly}
          tags={tags}
          practice={practice}
          tutor={tutor}
          open={open}
          follow={follow}
          currentUnit={currentUnit}
          showTranscript={showTranscript}
          setPractice={setPractice}
          setTutor={setTutor}
          setFollow={setFollow}
          pause={pause}
          onAskTutor={onAskTutor}
          onQuizUnit={onQuizUnit}
          onQuickNoteForUnit={onQuickNoteForUnit}
          t={t}
        />
        <VideoStudyPanel
          props={props}
          section={section}
          currentUnit={currentUnit}
          tutor={tutor}
          practice={practice}
          open={open}
          follow={follow}
          transcript={transcript}
          playbackNav={playbackNav}
          timeline={timeline}
          setFollow={setFollow}
          showTranscript={showTranscript}
          seek={seek}
          pause={pause}
          t={t}
        />
      </div>
    </div>
  );
}

const id = "youtube-study";
if (!documentViewerRegistry.has(id)) {
  documentViewerRegistry.register({ id, label: "YouTube", supportedTypes: ["md"], component: VideoStudyViewer });
}
export const YouTubeViewer = documentViewerRegistry.require(id).component as typeof VideoStudyViewer;
