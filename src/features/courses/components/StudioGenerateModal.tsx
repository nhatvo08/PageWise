import {studioLabel} from "../labels";
import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseDetail, GenerateStudioArtifactInput, StudioGeneratableKind } from "../schemas";
import { NotebookDialog, primary } from "./NotebookDialog";
export function StudioGenerateModal({
  kind,
  course,
  selected,
  close,
  run,
}: {
  kind: StudioGeneratableKind;
  course: CourseDetail;
  selected: string[];
  close: () => void;
  run: (input: GenerateStudioArtifactInput) => void;
}) {
  const { locale, t } = useApp(),
    [ids, set] = useState(selected);
  return (
    <NotebookDialog title={t("nbCreate2") + " · " + studioLabel(kind,t)} close={close}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          run({
            kind,
            locale,
            documentIds: ids,
            count: Number(form.get("count")),
            customInstructions: [form.get("focus"), form.get("depth"), form.get("count")].join(" · "),
          });
          close();
        }}
      >
        <textarea maxLength={920} name="focus" placeholder={t("nbAudioFocusPlaceholder")} />
        <div className="flex flex-wrap gap-3">
          <label>
            {t("nbCount2")} <input type="number" name="count" min={1} max={30} defaultValue={6} required />
          </label>
          <select name="depth" defaultValue={t("nbLengths").split("|")[1]}>
            {t("nbLengths")
              .split("|")
              .map((x) => (
                <option key={x}>{x}</option>
              ))}
          </select>
        </div>
        <div className="grid max-h-56 gap-2 overflow-auto">
          {course.documents.map((d) => (
            <label key={d.id}>
              <input
                type="checkbox"
                checked={ids.includes(d.id)}
                onChange={(e) => set(e.target.checked ? [...ids, d.id] : ids.filter((v) => v !== d.id))}
              />{" "}
              {d.title}
            </label>
          ))}
        </div>
        <button disabled={!ids.length} className={primary}>
          {t("nbCreate2")}
        </button>
      </form>
    </NotebookDialog>
  );
}
