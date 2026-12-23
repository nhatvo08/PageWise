import { ArrowLeft, Download, Maximize2, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseStudioItem } from "../schemas";
interface Props {
  resetPlayback: () => void;
  onBack: () => void;
  hasStudioAudio: boolean;
  audioUrl: string;
  onExpandFocus?: () => void;
  onDelete: (id: string) => Promise<void>;
  item: CourseStudioItem;
  setActionError: (s: string | null) => void;
}
export function AudioToolbar({
  resetPlayback,
  onBack,
  hasStudioAudio,
  audioUrl,
  onExpandFocus,
  onDelete,
  item,
  setActionError,
}: Props) {
  const { t } = useApp();
  return (
    <>
      {" "}
      {/* Header Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2" style={{ borderColor: "var(--border-subtle)" }}>
        <button
          type="button"
          onClick={() => {
            resetPlayback();
            onBack();
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Studio</span>
        </button>

        <div className="flex items-center gap-1">
          {hasStudioAudio && (
            <a
              href={`${audioUrl}?download=1`}
              className="rounded-lg p-1.5 hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
              title="Download Audio"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          )}
          {onExpandFocus && (
            <button
              type="button"
              onClick={onExpandFocus}
              className="rounded-lg p-1.5 cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
              title={t("nbFocusView")}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              resetPlayback();
              setActionError(null);
              try {
                await onDelete(item.id);
              } catch (err) {
                setActionError(err instanceof Error ? err.message : "Failed to delete audio overview");
              }
            }}
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: "var(--danger)" }}
            title={t("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </>
  );
}
