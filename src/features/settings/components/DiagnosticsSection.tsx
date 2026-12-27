"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  fetchDiagnosticsLogsApi,
  fetchDiagnosticsSummaryApi,
  manageDiagnosticsLogsApi,
  type DiagnosticsLogItem,
  type DiagnosticsSummaryData,
} from "../diagnostics-api";
import type { AppSettingsValues, SaveIndicatorState } from "../types";
import { ClipperSection } from "./ClipperSection";
import { DataBackupSection } from "./DataBackupSection";
import { DiagnosticsLogsTable } from "./DiagnosticsLogsTable";
import {
  DiagnosticsDbStatsSection,
  DiagnosticsOverviewSection,
  ExperimentalFlagsSection,
} from "./DiagnosticsSectionParts";

export interface DiagnosticsSectionProps {
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function DiagnosticsSection({
  locale,
  appSettings,
  saveStatus,
  onUpdate,
}: DiagnosticsSectionProps) {
  const isVi = locale === "vi";
  const [summary, setSummary] = useState<DiagnosticsSummaryData | null>(null);
  const [logs, setLogs] = useState<DiagnosticsLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [taskFilter, setTaskFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, list] = await Promise.all([
        fetchDiagnosticsSummaryApi(),
        fetchDiagnosticsLogsApi({
          task: taskFilter,
          status: statusFilter,
          search,
          limit: 100,
        }),
      ]);
      setSummary(sum);
      setLogs(list);
    } finally {
      setLoading(false);
    }
  }, [taskFilter, statusFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePrune = async () => {
    await manageDiagnosticsLogsApi("prune");
    await loadAll();
  };

  const confirmClearLogs = async () => {
    setClearingLogs(true);
    try {
      await manageDiagnosticsLogsApi("clear");
      await loadAll();
      setClearConfirmOpen(false);
    } finally {
      setClearingLogs(false);
    }
  };

  const toggleFlag = (flagId: string) => {
    const current = appSettings.experimentalFlags[flagId] ?? false;
    onUpdate(
      {
        experimentalFlags: {
          ...appSettings.experimentalFlags,
          [flagId]: !current,
        },
      },
      { immediate: true }
    );
  };

  return (
    <div className="space-y-5">
      <DataBackupSection />
      <ClipperSection />

      <DiagnosticsOverviewSection
        isVi={isVi}
        summary={summary}
        appSettings={appSettings}
        saveStatus={saveStatus}
        onRefresh={() => void loadAll()}
        onUpdate={onUpdate}
      />

      <ExperimentalFlagsSection
        isVi={isVi}
        experimentalFlags={appSettings.experimentalFlags}
        onToggleFlag={toggleFlag}
      />

      {summary && (
        <DiagnosticsDbStatsSection isVi={isVi} dbStats={summary.dbStats} />
      )}

      <DiagnosticsLogsTable
        locale={locale}
        logs={logs}
        loading={loading}
        taskFilter={taskFilter}
        statusFilter={statusFilter}
        search={search}
        onTaskFilterChange={setTaskFilter}
        onStatusFilterChange={setStatusFilter}
        onSearchChange={setSearch}
        onPrune={() => void handlePrune()}
        onClear={() => setClearConfirmOpen(true)}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title={isVi ? "Xóa toàn bộ nhật ký AI?" : "Clear all AI request logs?"}
        description={
          isVi
            ? "Thao tác này sẽ xóa toàn bộ lịch sử nhật ký yêu cầu AI hiện có."
            : "This will permanently remove all stored AI request logs."
        }
        confirmLabel={isVi ? "Xóa nhật ký" : "Clear logs"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        loading={clearingLogs}
        onCancel={() => {
          if (!clearingLogs) setClearConfirmOpen(false);
        }}
        onConfirm={() => void confirmClearLogs()}
      />
    </div>
  );
}
