import { FolderPlus, Upload } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

const options = [
  ["file", Upload, "workspaceAddFile"],
  ["folder", FolderPlus, "workspaceAddFolder"],
] as const;

export function WorkspaceUploadButtons({ disabled, onPick }: {
  disabled: boolean;
  onPick: (kind: "file" | "folder") => void;
}) {
  const { t } = useApp();
  return options.map(([kind, Icon, label]) => (
    <button
      key={kind}
      type="button"
      disabled={disabled}
      onClick={() => onPick(kind)}
      className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-50"
      style={{ color: "var(--text-primary)" }}
    >
      <Icon className="h-4 w-4 opacity-75" />
      <span>{t(label)}</span>
    </button>
  ));
}
