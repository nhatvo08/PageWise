"use client";

import { Tag, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface CustomPropertiesProps {
  t: ReturnType<typeof useApp>["t"];
  tags: string[];
  inlineTags: Set<string> | undefined;
  locale: "vi" | "en";
  onRemoveTag: ((tag: string, isInline: boolean) => void) | undefined;
  onChangeTags: (tags: string[]) => void;
  tagInput: string;
  setTagInput: React.Dispatch<React.SetStateAction<string>>;
  addTag: (raw: string) => void;
  aliases: string[];
  onChangeAliases: (aliases: string[]) => void;
  aliasInput: string;
  setAliasInput: React.Dispatch<React.SetStateAction<string>>;
  addAlias: (raw: string) => void;
}

export function CustomProperties({
  t, tags, inlineTags, locale, onRemoveTag, onChangeTags, tagInput, setTagInput, addTag,
  aliases, onChangeAliases, aliasInput, setAliasInput, addAlias,
}: CustomPropertiesProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {/* Tags */}
      <div className="min-w-0 space-y-1">
        <div
          className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          <Tag className="h-3 w-3 shrink-0" />
          <span>{t("vaultPropTags")}</span>
        </div>
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 min-h-[32px]"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {tags.map((tg) => {
            const isInline = Boolean(inlineTags?.has(tg.toLowerCase()));
            return (
              <span
                key={tg}
                title={
                  isInline
                    ? locale === "vi"
                      ? "Tag viết trong nội dung (#tag) — bấm X để gỡ khỏi bài (Ctrl+Z để hoàn tác)"
                      : "Inline #tag in note body — click X to remove from content (Ctrl+Z to undo)"
                    : locale === "vi"
                      ? "Tag thuộc tính"
                      : "Property tag"
                }
                className="inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                style={{
                  backgroundColor: isInline
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                  color: isInline
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <span className="truncate">{isInline ? `#${tg}` : tg}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (onRemoveTag) {
                      onRemoveTag(tg, isInline);
                    } else {
                      onChangeTags(tags.filter((x) => x !== tg));
                    }
                  }}
                  aria-label={`Remove ${isInline ? "#" : ""}${tg}`}
                  className="shrink-0 cursor-pointer opacity-70 hover:opacity-100"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addTag(tagInput);
              }
            }}
            onBlur={() => tagInput.trim() && addTag(tagInput)}
            placeholder={t("addTagPlaceholder")}
            className="min-w-[84px] flex-1 bg-transparent text-[11px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />
        </div>
      </div>

      {/* Aliases */}
      <div className="min-w-0 space-y-1">
        <div
          className="text-[10px] font-semibold uppercase tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          {t("vaultPropAliases")}
        </div>
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 min-h-[32px]"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {aliases.map((al) => (
            <span
              key={al}
              className="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-secondary)",
              }}
            >
              <span className="truncate">{al}</span>
              <button
                type="button"
                onClick={() =>
                  onChangeAliases(aliases.filter((x) => x !== al))
                }
                aria-label={`Remove alias ${al}`}
                className="shrink-0 cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          <input
            value={aliasInput}
            onChange={(e) => setAliasInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addAlias(aliasInput);
              }
            }}
            onBlur={() => aliasInput.trim() && addAlias(aliasInput)}
            placeholder={t("vaultAliasesPlaceholder")}
            className="min-w-[96px] flex-1 bg-transparent text-[11px] outline-none"
            style={{ color: "var(--text-primary)" }}
          />
        </div>
      </div>
    </div>
  );
}
