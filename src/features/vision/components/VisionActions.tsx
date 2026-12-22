"use client";

import { Sparkles, Image as ImageIcon, Loader2, AlertCircle, Send } from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { VisionAction, VisionCaptureRequest } from "../schemas";

interface VisionActionsProps {
  capture: VisionCaptureRequest;
  actions: { key: VisionAction; label: string; icon: typeof Sparkles; }[];
  action: 'custom' | 'explain_diagram' | 'extract_table_latex' | 'create_flashcard';
  loading: boolean;
  runAnalysis: (targetCapture: VisionCaptureRequest, nextAction: VisionAction, promptOverride?: string) => Promise<void>;
  onOpenImageOcclusion: ((capture: VisionCaptureRequest) => void) | undefined;
  locale: "vi" | "en";
  customPrompt: string;
  setCustomPrompt: React.Dispatch<React.SetStateAction<string>>;
  error: string | null;
  resultMd: string;
}

export function VisionActions({
  capture, actions, action, loading, runAnalysis, onOpenImageOcclusion, locale, customPrompt,
  setCustomPrompt, error, resultMd,
}: VisionActionsProps) {
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
      {/* Captured Thumbnail + Action Tabs */}
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={capture.imageDataUrl}
          alt={capture.unitLabel}
          className="max-h-36 max-w-[220px] rounded-xl border object-contain shrink-0"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <div className="flex-1 space-y-2 w-full">
          <div className="flex flex-wrap gap-1.5">
            {actions.map((a) => {
              const Icon = a.icon;
              const active = action === a.key;
              return (
                <button
                  key={a.key}
                  type="button"
                  disabled={loading}
                  onClick={() => void runAnalysis(capture, a.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors disabled:opacity-50"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{a.label}</span>
                </button>
              );
            })}
            {onOpenImageOcclusion && (
              <button
                type="button"
                onClick={() => onOpenImageOcclusion(capture)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors hover:opacity-90"
                style={{
                  backgroundColor: "rgba(234, 88, 12, 0.12)",
                  borderColor: "rgba(234, 88, 12, 0.45)",
                  color: "#c2410c",
                }}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>
                  {locale === "vi"
                    ? "Che nhãn (Occlusion)"
                    : "Image Occlusion"}
                </span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!customPrompt.trim() || loading) return;
              void runAnalysis(capture, "custom", customPrompt.trim());
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder={
                locale === "vi"
                  ? "Hỏi thêm câu hỏi riêng về hình này..."
                  : "Ask a custom question about this image..."
              }
              className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <button
              type="submit"
              disabled={!customPrompt.trim() || loading}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <Send className="h-3 w-3" />
            </button>
          </form>
        </div>
      </div>

      {/* Result Area */}
      {loading && (
        <div
          className="flex items-center justify-center gap-2 rounded-xl border py-10 text-xs"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <Loader2
            className="h-4 w-4 animate-spin"
            style={{ color: "var(--accent)" }}
          />
          <span>
            {locale === "vi"
              ? "AI đang đọc và phân tích hình ảnh..."
              : "Analyzing visual content with AI..."}
          </span>
        </div>
      )}

      {error && (
        <div
          className="flex items-start gap-2 rounded-xl px-3.5 py-3 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {!loading && resultMd && (
        <div
          className="rounded-xl border p-4 reader-prose text-sm leading-relaxed"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <RichMarkdown content={resultMd} enableRichBlocks bare />
        </div>
      )}
    </div>
  );
}
