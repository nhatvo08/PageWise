"use client";

import { useState, type ReactNode } from "react";
import { Download, Search } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { changeRange, type CellStyle } from "../sheet-tools";
import type { SpreadsheetSheetData as Sheet } from "../structured-types";
import type { sheetRange } from "../sheet-range";
import { Tool, UndoRedoQuickTools } from "./ArtifactControls";
import { OfficeRibbon } from "./office-ui/OfficeShell";
import {
  SheetDataTab,
  SheetFormulasTab,
  SheetHomeTab,
  SheetInsertTab,
  SheetViewTab,
} from "./ArtifactSheetRibbonParts";

interface Props {
  sheet: Sheet;
  locale: Locale;
  address: string;
  range: ReturnType<typeof sheetRange>;
  canUndo: boolean;
  canRedo: boolean;
  showFormulas: boolean;
  showGridlines: boolean;
  busyExport: boolean;
  isMerged: boolean;
  query: string;
  visualTools?: ReactNode;
  onQueryChange: (q: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenFind: () => void;
  onOpenValidation: () => void;
  onToggleMerge: () => void;
  onToggleShowFormulas: () => void;
  onToggleGridlines: () => void;
  onInsertFunction: (fn: string) => void;
  onFreezeMode: (mode: "none" | "top-row" | "first-col" | "selected") => void;
  onSortCol: (dir: "asc" | "desc") => void;
  onAddRow: () => void;
  onAddCol: () => void;
  onRestructure: (axis: "row" | "col", delta: 1 | -1) => void;
  onCopy: () => void;
  onExport: (format: "xlsx" | "csv") => void;
  onSheet: (sheet: Sheet) => void;
  onFit: () => void;
}

export function ArtifactSheetRibbon({
  sheet, locale, address, range, canUndo, canRedo, showFormulas, showGridlines,
  busyExport, isMerged, query, visualTools, onQueryChange, onUndo, onRedo,
  onOpenFind, onOpenValidation, onToggleMerge, onToggleShowFormulas, onToggleGridlines,
  onInsertFunction, onFreezeMode, onSortCol, onAddRow, onAddCol, onRestructure,
  onCopy, onExport, onSheet, onFit,
}: Props) {
  const t = translations[locale];
  const vi = locale === "vi";
  const [tab, setTab] = useState("home");
  const [collapsed, setCollapsed] = useState(false);

  const style = sheet.styles?.[address] ?? {};
  const apply = (change: Partial<CellStyle> | "clear" | "fill") =>
    onSheet(changeRange(sheet, range.indices, range.left, range.right, change));

  const tabs = [
    { id: "home", label: vi ? "Trang chủ" : "Home" },
    { id: "insert", label: vi ? "Chèn" : "Insert" },
    { id: "formulas", label: vi ? "Công thức" : "Formulas" },
    { id: "data", label: vi ? "Dữ liệu" : "Data" },
    { id: "view", label: vi ? "Xem" : "View" },
  ];

  return (
    <OfficeRibbon
      brand="excel"
      tabs={tabs}
      activeTab={tab}
      onTabChange={setTab}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed(c => !c)}
      quickAccess={
        <>
          <UndoRedoQuickTools vi={vi} canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} />
          <Tool title={vi ? "Tìm & Thay thế (Ctrl+H)" : "Find & Replace (Ctrl+H)"} onClick={onOpenFind}>
            <Search />
          </Tool>
        </>
      }
      rightSlot={
        <>
          <Tool title="Export .xlsx" disabled={busyExport} onClick={() => onExport("xlsx")}>
            <Download />.xlsx
          </Tool>
          <Tool title="Export .csv" disabled={busyExport} onClick={() => onExport("csv")}>
            .csv
          </Tool>
        </>
      }
    >
      {tab === "home" && (
        <SheetHomeTab
          vi={vi}
          t={t}
          sheet={sheet}
          range={range}
          style={style}
          isMerged={isMerged}
          onCopy={onCopy}
          onToggleMerge={onToggleMerge}
          onSheet={onSheet}
          onFit={onFit}
          apply={apply}
        />
      )}
      {tab === "insert" && (
        <SheetInsertTab
          vi={vi}
          t={t}
          visualTools={visualTools}
          onAddRow={onAddRow}
          onAddCol={onAddCol}
          onRestructure={onRestructure}
        />
      )}
      {tab === "formulas" && (
        <SheetFormulasTab
          vi={vi}
          showFormulas={showFormulas}
          onInsertFunction={onInsertFunction}
          onToggleShowFormulas={onToggleShowFormulas}
        />
      )}
      {tab === "data" && (
        <SheetDataTab
          vi={vi}
          t={t}
          query={query}
          onQueryChange={onQueryChange}
          onSortCol={onSortCol}
          onOpenValidation={onOpenValidation}
          onRestructure={onRestructure}
        />
      )}
      {tab === "view" && (
        <SheetViewTab
          vi={vi}
          sheet={sheet}
          showGridlines={showGridlines}
          onFreezeMode={onFreezeMode}
          onToggleGridlines={onToggleGridlines}
        />
      )}
    </OfficeRibbon>
  );
}
