import Link from "next/link";
import {
  ArrowLeft,
  BookPlus,
  Check,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileOutput,
  Loader2,
  Maximize2,
  Pin,
  Save,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseStudioItem } from "../schemas";
interface Props {
  onBack: () => void;
  setEditing: React.Dispatch<React.SetStateAction<boolean>>;
  editing: boolean;
  dirty: boolean;
  saving: boolean;
  handleSave: () => Promise<void>;
  handleDownloadMd: () => void;
  handleTogglePin: () => Promise<void>;
  item: CourseStudioItem;
  onExpandFocus?: () => void;
  handleDelete: () => Promise<void>;
  converting: boolean;
  handleConvert: () => Promise<void>;
  exporting: boolean;
  handleExportNotes: () => Promise<void>;
}
export function StudioToolbar({
  onBack,
  setEditing,
  editing,
  dirty,
  saving,
  handleSave,
  handleDownloadMd,
  handleTogglePin,
  item,
  onExpandFocus,
  handleDelete,
  converting,
  handleConvert,
  exporting,
  handleExportNotes,
}: Props) {
  const { t, locale } = useApp();
  return (
    <>
      {" "}
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-b px-3 py-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Studio</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {editing ? <Eye className="h-3 w-3" /> : <Edit3 className="h-3 w-3" />}
            <span>{editing ? (locale === "vi" ? "Xem" : "Preview") : locale === "vi" ? "Sửa" : "Edit"}</span>
          </button>

          {dirty && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              <span>{t("save")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadMd}
            title="Download Markdown"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePin()}
            title="Pin"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{
              color: item.isPinned ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>

          {onExpandFocus && (
            <button
              type="button"
              onClick={onExpandFocus}
              title={t("nbFocusView")}
              className="rounded-lg p-1.5 cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleDelete()}
            title={t("delete")}
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {/* Knowledge Loop Actions Bar */}
      <div
        className="flex flex-wrap items-center gap-1.5 border-b px-3 py-2 text-[11px]"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          disabled={converting}
          onClick={() => void handleConvert()}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
          style={{
            backgroundColor: item.convertedDocumentId ? "var(--accent-soft)" : "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: item.convertedDocumentId ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          {converting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : item.convertedDocumentId ? (
            <Check className="h-3 w-3" />
          ) : (
            <BookPlus className="h-3 w-3" />
          )}
          <span>{item.convertedDocumentId ? t("nbConvertedToSource") : t("nbConvertToSource")}</span>
        </button>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExportNotes()}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
          style={{
            backgroundColor: item.exportedNoteId ? "var(--accent-soft)" : "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: item.exportedNoteId ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          {exporting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : item.exportedNoteId ? (
            <Check className="h-3 w-3" />
          ) : (
            <FileOutput className="h-3 w-3" />
          )}
          <span>{item.exportedNoteId ? t("nbExportedToNotes") : t("nbExportToNotes")}</span>
        </button>

        {item.exportedNoteId && (
          <Link
            href={`/notes?note=${encodeURIComponent(item.exportedNoteId)}`}
            className="inline-flex items-center gap-0.5 font-semibold underline"
            style={{ color: "var(--accent)" }}
          >
            <span>/notes</span>
            <ExternalLink className="h-2.5 w-2.5" />
          </Link>
        )}
      </div>
    </>
  );
}
