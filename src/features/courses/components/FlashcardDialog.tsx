import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { commitCourseFlashcardsApi } from "../api";
import { NotebookDialog, primary } from "./NotebookDialog";
export function FlashcardDialog(p: {
  courseId: string;
  docId: string;
  front: string;
  back: string;
  unit: number;
  close: () => void;
  saved: () => void;
}) {
  const { t } = useApp(),
    [error, report] = useState("");
  return (
    <NotebookDialog title={t("nbSaveCard")} close={p.close}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await commitCourseFlashcardsApi(p.courseId, [
              {
                front: String(f.get("q")),
                back: String(f.get("a")),
                unitIndex: p.unit,
                documentId: p.docId,
                documentTitle: "",
                unitLabel: "",
                cardType: "qa",
              },
            ]);
            p.saved();
            p.close();
          } catch (e) {
            report(String(e));
          }
        }}
      >
        <textarea name="q" required minLength={2} maxLength={1200} defaultValue={p.front.slice(0, 1200)} placeholder={t("nbQ")} />
        <textarea name="a" rows={7} required maxLength={2000} defaultValue={p.back.slice(0, 2000)} placeholder={t("nbA")} />
        <button className={primary}>{t("nbStore")}</button>
        {error}
      </form>
    </NotebookDialog>
  );
}
