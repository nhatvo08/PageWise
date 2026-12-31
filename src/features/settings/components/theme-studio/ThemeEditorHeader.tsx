import { Check, Eye, X } from "lucide-react";
import { autoFixPaletteContrast, type ThemeBaseMode, type ThemeCategory } from "../../theme-studio";
import { ThemeStudioPreview } from "./ThemeStudioPreview";
import type { ThemeStudioEditorProps } from "./ThemeStudioEditor";

export function ThemeEditorHeader({
  draft,
  locale,
  isEditingExisting,
  livePreviewOnPage,
  onToggleLivePreview,
  onChange,
  onSave,
  onCancel,
}: ThemeStudioEditorProps) {
  const isVi = locale === "vi";
  return (
    <div
      className="rounded-xl border p-4 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            {isEditingExisting
              ? isVi
                ? "Chỉnh sửa Theme tùy chỉnh"
                : "Edit Custom Theme"
              : isVi
                ? "Tạo Theme mới"
                : "Create Custom Theme"}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            {isVi
              ? "Mọi thay đổi đều được kiểm tra độ tương phản WCAG và lưu an toàn bằng design token."
              : "Every token is validated and WCAG-checked with zero raw CSS injection."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={livePreviewOnPage}
            onClick={() => onToggleLivePreview(!livePreviewOnPage)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: livePreviewOnPage ? "var(--accent-soft)" : "var(--bg-primary)",
              borderColor: livePreviewOnPage ? "var(--accent)" : "var(--border-subtle)",
              color: livePreviewOnPage ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{isVi ? "Thử trực tiếp toàn app" : "Live-preview on app"}</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <X className="h-3.5 w-3.5" />
            <span>{isVi ? "Hủy" : "Cancel"}</span>
          </button>
          <button
            type="button"
            onClick={onSave}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Check className="h-3.5 w-3.5" />
            <span>{isVi ? "Lưu & Áp dụng" : "Save & Apply"}</span>
          </button>
        </div>
      </div>

      {/* Name, Base Mode & Category */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="space-y-1 block">
          <span className="font-semibold block">
            {isVi ? "Tên Theme" : "Theme Name"}
          </span>
          <input
            type="text"
            value={draft.name}
            maxLength={48}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
            placeholder={isVi ? "VD: Đêm Sương Xanh" : "e.g. Deep Ocean Night"}
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </label>

        <label className="space-y-1 block">
          <span className="font-semibold block">
            {isVi ? "Hệ sáng/tối gốc (Reader & Code)" : "Base Polarity (Reader & Code)"}
          </span>
          <select
            value={draft.baseMode}
            onChange={(e) =>
              onChange({ ...draft, baseMode: e.target.value as ThemeBaseMode })
            }
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="dark">{isVi ? "Tối (Dark)" : "Dark"}</option>
            <option value="light">{isVi ? "Sáng (Light)" : "Light"}</option>
            <option value="sepia">{isVi ? "Giấy ấm (Sepia)" : "Sepia"}</option>
          </select>
        </label>

        <label className="space-y-1 block">
          <span className="font-semibold block">
            {isVi ? "Phân nhóm" : "Collection Category"}
          </span>
          <select
            value={draft.category}
            onChange={(e) =>
              onChange({ ...draft, category: e.target.value as ThemeCategory })
            }
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="dark">{isVi ? "Tối" : "Dark"}</option>
            <option value="light">{isVi ? "Sáng" : "Light"}</option>
            <option value="paper">{isVi ? "Giấy & Tự nhiên" : "Paper & Nature"}</option>
            <option value="artistic">{isVi ? "Nghệ thuật" : "Artistic"}</option>
          </select>
        </label>
      </div>

      {/* Live Workspace Preview + Contrast Checker */}
      <ThemeStudioPreview
        theme={draft}
        locale={locale}
        onAutoFixContrast={() =>
          onChange({
            ...draft,
            palette: autoFixPaletteContrast(draft.palette, draft.baseMode),
          })
        }
      />
    </div>
  );
}
