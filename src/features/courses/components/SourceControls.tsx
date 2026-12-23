import { roleLabel } from "../labels";
import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";
import { setCourseDocumentsApi } from "../api";
import { courseDocRoleSchema, type CourseDetail, type CourseDocumentItem } from "../schemas";
import { NotebookDialog, primary, soft } from "./NotebookDialog";
export function SourceControls({
  doc,
  course,
  updated,
}: {
  doc: CourseDocumentItem;
  course: CourseDetail;
  updated: (ids: string[]) => void;
}) {
  const { t } = useApp(),
    [open, toggle] = useState(false),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  async function save(data?: FormData) {
    try {
      wait(true);
      await setCourseDocumentsApi(
        course.id,
        course.documents
          .filter((d) => data || d.id !== doc.id)
          .map((d) =>
            d.id === doc.id && data
              ? {
                  documentId: d.id,
                  role: courseDocRoleSchema.parse(data.get("role")),
                  groupName: String(data.get("group")),
                  notes: String(data.get("notes")),
                }
              : { documentId: d.id, role: d.role },
          ),
      );
      updated([]);
      toggle(false);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  async function extract() {
    try {
      wait(true);
      await apiFetch("/api/documents/" + doc.id + "/extract", { method: "POST", body: {} });
      window.dispatchEvent(new Event("pw-indexed"));
      updated([]);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
      <span>
        {doc.fileType.toUpperCase()} · RAG {doc.chunkCount} · Vec {doc.embedded}
      </span>
      {doc.ocrStatus !== "none" && (
        <button
          className={soft}
          disabled={busy || doc.fileType === "pdf" || doc.ocrStatus === "processing" || doc.ocrStatus === "done"}
          onClick={extract}
        >
          {["audio", "video"].includes(doc.fileType) ? "STT" : "OCR"} ·{" "}
          {busy ? "…" : t("nbStates").split("|")[["needed", "processing", "done", "failed"].indexOf(doc.ocrStatus || "")]}
        </button>
      )}
      <button title={t("nbModify")} className={soft + " ml-auto"} onClick={() => toggle(true)}>
        •••
      </button>
      {error && <p role="alert">{error}</p>}
      {open && (
        <NotebookDialog title={doc.title} close={() => toggle(false)}>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void save(new FormData(e.currentTarget));
            }}
          >
            <label>
              {t("nbGroup")} <input name="group" maxLength={120} defaultValue={doc.groupName} />
            </label>
            <label>
              {t("nbRoles")}{" "}
              <select name="role" defaultValue={doc.role}>
                {courseDocRoleSchema.options.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role, t)}
                  </option>
                ))}
              </select>
            </label>
            <textarea name="notes" placeholder={t("nbSourceNotes")} defaultValue={doc.notes} maxLength={4000} />
            <button className={primary} disabled={busy}>
              {t("nbStore")}
            </button>
            <button type="button" className="text-red-500" disabled={busy} onClick={() => save()}>
              {t("nbDetach")}
            </button>
            {error}
          </form>
        </NotebookDialog>
      )}
    </div>
  );
}
