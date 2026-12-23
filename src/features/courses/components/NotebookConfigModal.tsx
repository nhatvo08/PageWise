import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { updateCourseApi } from "../api";
import { notebookConfigSchema, type CourseDetail } from "../schemas";
import { NotebookDialog, primary } from "./NotebookDialog";
export function NotebookConfigModal({ course, close }: { course: CourseDetail; close: () => void }) {
  const { t } = useApp(),
    [error, report] = useState("");
  const cfg = course.notebookConfig || notebookConfigSchema.parse({});
  return (
    <NotebookDialog title={t("nbSettings2")} close={close}>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await updateCourseApi(course.id, {
              notebookConfig: notebookConfigSchema.parse({ ...Object.fromEntries(f), strictGrounding: f.has("strictGrounding") }),
            });
            window.dispatchEvent(new Event("pw-indexed"));
            close();
          } catch (e) {
            report(String(e));
          }
        }}
      >
        <label>
          {t("nbPersona")}{" "}
          <select name="persona" defaultValue={cfg.persona}>
            {["tutor", "critic", "exam", "executive", "custom"].map((v, i) => (
              <option value={v} key={v}>
                {t("nbPersonas").split("|")[i]}
              </option>
            ))}
          </select>
        </label>
        <textarea
          name="customInstructions"
          rows={4}
          placeholder={t("nbCustom2")}
          defaultValue={cfg.customInstructions}
          maxLength={4000}
        />
        <label>
          {t("nbLength2")}{" "}
          <select name="responseLength" defaultValue={cfg.responseLength}>
            {["short", "balanced", "deep"].map((v, i) => (
              <option value={v} key={v}>
                {t("nbLengths").split("|")[i]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" defaultChecked={cfg.strictGrounding} name="strictGrounding" /> {t("nbScopeStrict")}
        </label>
        {error}
        <button className={primary}>{t("nbStore")}</button>
      </form>
    </NotebookDialog>
  );
}
