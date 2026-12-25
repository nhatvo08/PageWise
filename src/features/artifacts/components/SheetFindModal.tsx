"use client";

import { useState } from "react";
import { OfficeModal } from "./office-ui/OfficeModal";
import { fieldStyle, Tool } from "./ArtifactControls";

interface SheetFindModalProps {
  open: boolean;
  locale: "vi" | "en";
  onClose: () => void;
  onReplaceAll: (find: string, replace: string, matchCase: boolean) => number;
}

export function SheetFindModal({ open, locale, onClose, onReplaceAll }: SheetFindModalProps) {
  const vi = locale === "vi";
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [count, setCount] = useState<number | null>(null);

  return (
    <OfficeModal
      open={open}
      title={vi ? "Tìm & Thay thế (Excel)" : "Find & Replace"}
      onClose={onClose}
      footer={
        <>
          <Tool title={vi ? "Đóng" : "Close"} onClick={onClose}>
            {vi ? "Đóng" : "Close"}
          </Tool>
          <button
            type="button"
            disabled={!find}
            onClick={() => setCount(onReplaceAll(find, replace, matchCase))}
            className="cursor-pointer rounded-md bg-[#217346] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1a5c38] disabled:opacity-40"
          >
            {vi ? "Thay thế tất cả" : "Replace All"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            {vi ? "Tìm nội dung" : "Find what"}
          </span>
          <input
            autoFocus
            className={fieldStyle + " w-full"}
            value={find}
            onChange={e => { setFind(e.target.value); setCount(null); }}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            {vi ? "Thay bằng" : "Replace with"}
          </span>
          <input
            className={fieldStyle + " w-full"}
            value={replace}
            onChange={e => setReplace(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={matchCase} onChange={e => setMatchCase(e.target.checked)} />
          {vi ? "Phân biệt chữ hoa / thường" : "Match case"}
        </label>
        {count !== null && (
          <p className="text-xs font-medium text-[#217346]">
            {vi ? `Đã thay thế ${count} ô.` : `Replaced ${count} cell(s).`}
          </p>
        )}
      </div>
    </OfficeModal>
  );
}

interface SheetValidationModalProps {
  open: boolean;
  locale: "vi" | "en";
  initialValues?: string[];
  onClose: () => void;
  onApply: (values: string[] | null) => void;
}

export function SheetValidationModal({
  open,
  locale,
  initialValues,
  onClose,
  onApply,
}: SheetValidationModalProps) {
  const vi = locale === "vi";
  const [text, setText] = useState((initialValues ?? []).join(", "));

  return (
    <OfficeModal
      open={open}
      title={vi ? "Xác thực dữ liệu (Danh sách chọn)" : "Data Validation (Dropdown List)"}
      onClose={onClose}
      footer={
        <>
          <Tool
            title={vi ? "Xóa xác thực" : "Clear Validation"}
            onClick={() => { onApply(null); onClose(); }}
          >
            {vi ? "Xóa" : "Clear"}
          </Tool>
          <button
            type="button"
            onClick={() => {
              const vals = text.split(",").map(s => s.trim()).filter(Boolean);
              onApply(vals.length ? vals : null);
              onClose();
            }}
            className="cursor-pointer rounded-md bg-[#217346] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1a5c38]"
          >
            {vi ? "Áp dụng" : "Apply"}
          </button>
        </>
      }
    >
      <div className="space-y-2">
        <p className="text-[11px] text-[var(--text-secondary)]">
          {vi
            ? "Nhập các giá trị dropdown cách nhau bằng dấu phẩy (ví dụ: Đang làm, Hoàn thành, Chờ duyệt):"
            : "Enter comma-separated dropdown options (e.g. Todo, In Progress, Done):"}
        </p>
        <input
          autoFocus
          className={fieldStyle + " w-full"}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Todo, In Progress, Done"
        />
      </div>
    </OfficeModal>
  );
}
