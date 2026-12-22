"use client";

import { useEffect } from "react";
import { Keyboard, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface CanvasShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const GROUPS: Array<{
  titleVi: string;
  titleEn: string;
  items: Array<{ keys: string; vi: string; en: string }>;
}> = [
  {
    titleVi: "Công cụ",
    titleEn: "Tools",
    items: [
      { keys: "V", vi: "Chọn / Di chuyển", en: "Select / Move" },
      { keys: "H / Space", vi: "Kéo khung nhìn (Pan)", en: "Hand / Pan" },
      { keys: "S", vi: "Vẽ hình khối", en: "Draw Shape" },
      { keys: "P", vi: "Bút vẽ tay (Pen)", en: "Freehand Pen" },
      { keys: "L", vi: "Đường thẳng / Mũi tên", en: "Line / Arrow" },
      { keys: "T", vi: "Thêm thẻ văn bản", en: "Add Text Card" },
    ],
  },
  {
    titleVi: "Chỉnh sửa & Bố cục",
    titleEn: "Edit & Arrange",
    items: [
      { keys: "Ctrl+Z / Ctrl+Y", vi: "Hoàn tác / Làm lại", en: "Undo / Redo" },
      { keys: "Ctrl+C / X / V", vi: "Chép / Cắt / Dán", en: "Copy / Cut / Paste" },
      { keys: "Ctrl+Shift+C / V", vi: "Chép / Dán kiểu (Format Painter)", en: "Copy / Paste Style" },
      { keys: "Ctrl+D", vi: "Nhân đôi", en: "Duplicate" },
      { keys: "Ctrl+G / Shift+G", vi: "Nhóm / Tách nhóm logic", en: "Group / Ungroup" },
      { keys: "Ctrl+Shift+L", vi: "Khóa / Mở khóa", en: "Toggle Lock" },
      { keys: "Ctrl+[ / ]", vi: "Đưa xuống / Lên bậc", en: "Send Backward / Forward" },
      { keys: "Arrow / Shift+Arrow", vi: "Dịch chuyển 4px / 20px", en: "Nudge 4px / 20px" },
      { keys: "Enter", vi: "Sửa nội dung thẻ đang chọn", en: "Edit Selected Card" },
    ],
  },
  {
    titleVi: "Khung nhìn & Lệnh nhanh",
    titleEn: "View & Commands",
    items: [
      { keys: "Ctrl+F", vi: "Tìm kiếm trên Canvas", en: "Search Canvas" },
      { keys: "Ctrl+M", vi: "Sửa Data / Tags / Liên kết", en: "Edit Data / Tags / Links" },
      { keys: "Ctrl+Shift+D", vi: "Thanh lệnh nhanh (Command Bar)", en: "Command Bar" },
      { keys: "Ctrl++ / - / 0", vi: "Phóng to / Thu nhỏ / 100%", en: "Zoom In / Out / 100%" },
      { keys: "Shift+1", vi: "Vừa khung hình (Fit View)", en: "Fit View" },
      { keys: "F11", vi: "Chế độ tập trung (Focus)", en: "Focus / Zen Mode" },
    ],
  },
];

export function CanvasShortcutsModal({ open, onClose }: CanvasShortcutsModalProps) {
  const { locale } = useApp();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--z-command,100)] flex items-center justify-center bg-black/45 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <Keyboard className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>
              {locale === "vi" ? "Phím tắt Canvas Studio" : "Canvas Studio Shortcuts"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-4 space-y-4 text-xs">
          {GROUPS.map((g) => (
            <div key={g.titleEn} className="space-y-1.5">
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? g.titleVi : g.titleEn}
              </div>
              <div className="space-y-1">
                {g.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-1"
                    style={{ backgroundColor: "var(--bg-primary)" }}
                  >
                    <span>{locale === "vi" ? item.vi : item.en}</span>
                    <kbd
                      className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
