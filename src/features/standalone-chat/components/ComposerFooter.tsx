"use client";

import { ArrowUp, CornerDownRight, ListOrdered, Mic, MicOff, Square } from "lucide-react";
import type { StandaloneRuntimeOptions } from "../types";
import { ExecutionModeBar } from "./ExecutionModeBar";

interface ComposerFooterProps {
  sttSupported: boolean;
  onToggleListening: () => void;
  listening: boolean;
  locale: 'vi' | 'en';
  streaming: boolean;
  onStop: () => void;
  onSend: () => void;
  canSend: boolean;
  canSteer?: boolean;
  onSteerOrQueue?: (mode: "auto" | "queue") => void;
  runtimeOptions: StandaloneRuntimeOptions;
  sessionId?: string | null;
  projectId?: string | null;
  onChangeRuntimeOptions: (patch: Partial<StandaloneRuntimeOptions>) => void;
}

export function ComposerFooter({
  sttSupported, onToggleListening, listening, locale, streaming, onStop, onSend, canSend,
  canSteer = false, onSteerOrQueue, runtimeOptions, sessionId, projectId,
  onChangeRuntimeOptions,
}: ComposerFooterProps) {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <ExecutionModeBar
        runtimeOptions={runtimeOptions}
        sessionId={sessionId}
        projectId={projectId}
        locale={locale}
        onChangeRuntimeOptions={onChangeRuntimeOptions}
      />

      {sttSupported && (
        <button
          type="button"
          onClick={onToggleListening}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
          style={{
            backgroundColor: listening
              ? "var(--danger-soft)"
              : undefined,
            color: listening ? "var(--danger)" : "var(--text-secondary)",
          }}
          title={
            listening
              ? locale === "vi"
                ? "Dừng ghi âm"
                : "Stop voice input"
              : locale === "vi"
                ? "Nhập bằng giọng nói"
                : "Voice input"
          }
        >
          {listening ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>
      )}

      {streaming ? (
        <>
          {canSteer && onSteerOrQueue && (
            <>
              <button
                type="button"
                onClick={() => onSteerOrQueue("auto")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
                title={
                  locale === "vi"
                    ? "Chỉnh hướng ngay ở bước tiếp theo (hoặc tự xếp hàng đợi)"
                    : "Steer next step (or auto-queue)"
                }
              >
                <CornerDownRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSteerOrQueue("queue")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title={locale === "vi" ? "Xếp vào hàng đợi" : "Add to queue"}
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onStop}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--text-primary)",
              color: "var(--bg-primary)",
            }}
            title={locale === "vi" ? "Dừng tạo phản hồi" : "Stop generating"}
          >
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={onSend}
          disabled={!canSend}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-all disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
          title={locale === "vi" ? "Gửi (Enter)" : "Send (Enter)"}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
