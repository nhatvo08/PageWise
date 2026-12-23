import { useState } from "react";
import { Settings2, Send, Square } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { courseCommands, mentionOptions, mentionedIds, parseCourseCommand } from "../course-commands";
import { NotebookConfigModal } from "./NotebookConfigModal";
import { primary, soft } from "./NotebookDialog";
import type { CourseDetail } from "../schemas";
export interface TurnOptions {
  ids?: string[];
  deep: boolean;
  web: boolean;
  save: boolean;
}
export function CourseChatComposer({
  course,
  input,
  setInput,
  sendMessage,
  streaming,
  stop,
}: {
  course: CourseDetail;
  input: string;
  setInput: (v: string) => void;
  sendMessage: (s?: string, options?: TurnOptions) => Promise<void>;
  streaming: boolean;
  stop: () => void;
}) {
  const { t, locale } = useApp(),
    [config, show] = useState(false),
    [tokens, pick] = useState<string[]>([]),
    [deep, toggle] = useState(false),
    [web, expand] = useState(false),
    [save, pin] = useState(false);
  const mention = input.match(/(?:^|\s)@([^@]*)$/),
    slash = /^\/[\w-]*$/.test(input);
  const cmd = parseCourseCommand(input, locale),
    research = deep || cmd.deep;
  const options = mentionOptions(course, "");
  return (
    <form
      className="relative space-y-2 border-t border-[var(--border-subtle)] p-3 text-xs"
      onSubmit={(e) => {
        e.preventDefault();
        if (streaming || !input.trim()) return;
        void sendMessage(cmd.message.slice(0, 4000), {
          ids: tokens.length ? mentionedIds(course, tokens) : undefined,
          deep: research,
          web,
          save,
        });
        pick([]);
      }}
    >
      {config && <NotebookConfigModal course={course} close={() => show(false)} />}
      {(mention || slash) && (
        <div className="absolute inset-x-2 bottom-full z-30 max-h-52 overflow-auto rounded-xl bg-[var(--bg-elevated)] p-2 shadow-xl">
          {mention
            ? mentionOptions(course, mention[1]).map((v) => (
                <button
                  type="button"
                  className="block w-full rounded p-2 text-left hover:bg-[var(--bg-secondary)]"
                  key={v.id}
                  onClick={() => {
                    pick([...new Set([...tokens, v.token])]);
                    setInput(input.slice(0, input.lastIndexOf("@")));
                  }}
                >
                  {v.kind === "group" ? "▣ " : "▤ "}
                  {v.label}
                </button>
              ))
            : courseCommands()
                .filter((c) => c.command.startsWith(input))
                .map((c) => (
                  <button
                    type="button"
                    className="block w-full rounded p-2 text-left hover:bg-[var(--bg-secondary)]"
                    key={c.id}
                    onClick={() => setInput(c.command + " ")}
                  >
                    {c.command} · {locale === "vi" ? c.labelVi : c.labelEn}
                  </button>
                ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" title={t("nbSettings2")} onClick={() => show(true)}>
          <Settings2 size={16} />
        </button>
        <label>
          <input type="checkbox" checked={research} onChange={() => toggle(!deep)} /> {t("nbDeep")}
        </label>
        {research && (
          <>
            <label>
              <input type="checkbox" checked={web} onChange={() => expand(!web)} /> {t("nbWeb")}
            </label>
            <label>
              <input type="checkbox" checked={save} onChange={() => pin(!save)} /> {t("nbDeepSave")}
            </label>
          </>
        )}
        {tokens.map((id) => (
          <button
            type="button"
            className={soft + " max-w-44 truncate text-[var(--accent)]"}
            key={id}
            onClick={() => pick(tokens.filter((x) => x !== id))}
          >
            @{options.find((x) => x.id === id)?.label} ×
          </button>
        ))}
      </div>
      <div className="flex gap-2 pr-10">
        <textarea
          rows={2}
          maxLength={4000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={t("nbAsk2")}
          className="min-w-0 flex-1 resize-none rounded-xl border border-[var(--border-subtle)] p-2"
        />
        {streaming ? (
          <button type="button" className={soft} title={t("nbStop2")} onClick={stop}>
            <Square size={16} />
          </button>
        ) : (
          <button className={primary} title={t("nbSend2")} disabled={!input.trim() || !course.documents.length}>
            <Send size={16} />
          </button>
        )}
      </div>
    </form>
  );
}
