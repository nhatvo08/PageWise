import { type VideoOptions, type UrlRenderMode, type ImportUrlInput, type VideoProgress } from "@/features/library";
import React from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseDocRole } from "../schemas";
import type { SourceTab, LibraryDocOption } from "./AddSourceModal";

export interface SourceTabsProps {
  tab: SourceTab;
  filter: string;
  setFilter: React.Dispatch<React.SetStateAction<string>>;
  locale: "vi" | "en";
  loadingLib: boolean;
  filtered: LibraryDocOption[];
  selectedMap: Map<string, CourseDocRole>;
  toggleDoc: (id: string) => void;
  setSelectedMap: React.Dispatch<React.SetStateAction<Map<string, CourseDocRole>>>;
  role: CourseDocRole;
  setRole: React.Dispatch<React.SetStateAction<CourseDocRole>>;
  busy: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleUploadFiles: (files: FileList | null) => Promise<void>;
  handleImportUrl: (e: React.FormEvent) => Promise<void>;
  urlInput: string;
  videoId: string | null;
  setVideo: React.Dispatch<React.SetStateAction<VideoOptions>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setUrlInput: React.Dispatch<React.SetStateAction<string>>;
  t: ReturnType<typeof useApp>["t"];
  video: VideoOptions;
  transcript: string | null;
  setTranscript: React.Dispatch<React.SetStateAction<string | null>>;
  renderMode: UrlRenderMode;
  setRenderMode: React.Dispatch<React.SetStateAction<UrlRenderMode>>;
  videoImport: {
    run: (input: ImportUrlInput) => Promise<{ id: string }>;
    progress: VideoProgress | null;
    cancel: () => void | undefined;
  };
  handlePasteText: (e: React.FormEvent) => Promise<void>;
  textTitle: string;
  setTextTitle: React.Dispatch<React.SetStateAction<string>>;
  textBody: string;
  setTextBody: React.Dispatch<React.SetStateAction<string>>;
}
