"use client";

import type {
  KnowledgeWorkspaceSettings,
  VaultAttachmentDefaultView,
} from "@/features/settings";

interface VaultSettingsGeneralTabProps {
  locale: "vi" | "en";
  settings: KnowledgeWorkspaceSettings;
  onPatchSettings: (partial: Partial<KnowledgeWorkspaceSettings>) => void;
}

export function VaultSettingsGeneralTab({
  locale,
  settings,
  onPatchSettings,
}: VaultSettingsGeneralTabProps) {
  const isVi = locale === "vi";

  return (
    <div className="space-y-4">
      <section
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <h4 className="text-xs font-bold">
          {isVi ? "Hiển thị tài liệu đính kèm & Trình soạn thảo" : "Document Embeds & Editor"}
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Chế độ hiển thị mặc định cho tài liệu nhúng" : "Default embedded document view"}
            </span>
            <select
              value={settings.vaultAttachmentDefaultView}
              onChange={(e) =>
                onPatchSettings({
                  vaultAttachmentDefaultView: e.target.value as VaultAttachmentDefaultView,
                })
              }
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="compact">
                {isVi ? "Thẻ thông minh gọn (bấm để mở xem trực tiếp)" : "Smart compact card (click to expand)"}
              </option>
              <option value="expanded">
                {isVi ? "Mở sẵn khung xem trực tiếp (PDF/Bảng/Slide/Media)" : "Expanded live preview by default"}
              </option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Định dạng tên Nhật ký (Daily Note)" : "Daily note title format"}
            </span>
            <input
              value={settings.vaultDailyNoteFormat}
              onChange={(e) =>
                onPatchSettings({ vaultDailyNoteFormat: e.target.value })
              }
              placeholder="YYYY-MM-DD"
              className="w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
          {[
            {
              key: "vaultWikiLinkPreview" as const,
              vi: "Xem trước nội dung khi rê chuột vào [[Wiki-link]]",
              en: "Show hover preview on [[Wiki-links]]",
            },
            {
              key: "vaultAutoSyncOnSave" as const,
              vi: "Tự đồng bộ giữa các tab trình duyệt khi lưu",
              en: "Refresh other browser tabs on note save",
            },
            {
              key: "graphShowOrphans" as const,
              vi: "Hiển thị ghi chú độc lập trên Đồ thị (Graph)",
              en: "Show orphan notes in Knowledge Graph",
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => onPatchSettings({ [item.key]: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span className="font-medium">{isVi ? item.vi : item.en}</span>
            </label>
          ))}
        </div>
      </section>

      <section
        className="rounded-xl border p-4 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <h4 className="text-xs font-bold">
          {isVi ? "Chính sách lưu giữ Thùng rác" : "Trash Retention Policy"}
        </h4>
        <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
          {isVi
            ? "Mọi ghi chú, thư mục, canvas và tệp đính kèm bị xóa sẽ được giữ an toàn trong mục Thùng rác trước khi tự động dọn dẹp."
            : "Deleted notes, folders, canvases, and attachments stay safely in Trash before automatic cleanup."}
        </p>
        <select
          value={settings.vaultTrashRetentionDays}
          onChange={(e) =>
            onPatchSettings({ vaultTrashRetentionDays: Number(e.target.value) })
          }
          className="w-full max-w-xs rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value={7}>{isVi ? "Tự xóa sau 7 ngày" : "Auto-purge after 7 days"}</option>
          <option value={30}>{isVi ? "Tự xóa sau 30 ngày (Khuyên dùng)" : "Auto-purge after 30 days (Recommended)"}</option>
          <option value={90}>{isVi ? "Tự xóa sau 90 ngày" : "Auto-purge after 90 days"}</option>
          <option value={0}>{isVi ? "Không bao giờ tự xóa" : "Never auto-purge"}</option>
        </select>
      </section>
    </div>
  );
}
