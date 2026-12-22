"use client";

import { ArrowUp, Mic, MicOff, Square } from "lucide-react";

interface ComposerFooterProps {
  sttSupported: boolean;
  onToggleListening: () => void;
  listening: boolean;
  locale: 'vi' | 'en';
  streaming: boolean;
  onStop: () => void;
  onSend: () => void;
  canSend: boolean;
}

export function ComposerFooter({
  sttSupported, onToggleListening, listening, locale, streaming, onStop, onSend, canSend,
}: ComposerFooterProps) {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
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
