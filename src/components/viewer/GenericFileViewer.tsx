import { FileArchive } from "lucide-react";
import { AttachmentPanel, type AttachmentProps } from "./AttachmentPanel";
export default function GenericFileViewer(props: AttachmentProps) {
  const doc = props.document;
  return (
    <section className="h-full overflow-auto p-5">
      <FileArchive className="mb-3 size-9 text-[var(--accent)]" />
      <h3 className="break-all font-bold">{doc.fileName}</h3>
      <small>
        {String(doc.mediaMeta?.mimeType || "")} · {doc.fileSize.toLocaleString()} B
      </small>
      <pre className="my-4 max-h-[45vh] overflow-auto whitespace-pre-wrap rounded-xl bg-[var(--bg-secondary)] p-4 text-xs">
        {doc.sections[0]?.content}
      </pre>
      <AttachmentPanel {...props} />
    </section>
  );
}
