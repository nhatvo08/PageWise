import type { ReactNode } from "react";
import { Panel, PanelResizeHandle } from "react-resizable-panels";
import { X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface Props {
  side: "left" | "right";
  compact: boolean;
  closeDrawer: () => void;
  children: ReactNode;
}

export function VaultSidePanel({ side, compact, closeDrawer, children }: Props) {
  const { t } = useApp();
  const left = side === "left";
  if (compact) {
    return (
      <section className="absolute inset-0 z-20 flex flex-col bg-bg-secondary" data-vault-drawer={side}>
        <div className="flex items-center justify-between border-b px-3 py-1 text-sm font-medium">
          {t(left ? "vaultSidebarLabel" : "vaultInspectorLabel")}
          <button type="button" className="rounded-lg p-2 hover:bg-bg-hover"
            aria-label={t("navCommandHintClose")} onClick={closeDrawer}>
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1">{children}</div>
      </section>
    );
  }
  const handle = <PanelResizeHandle className="w-1 bg-border-subtle hover:bg-accent transition-colors cursor-col-resize" />;
  return (
    <>
      {!left && handle}
      <Panel id={left ? "vault-left" : "vault-right"} order={left ? 1 : 3}
        defaultSize={left ? 21 : 22} minSize={15} maxSize={left ? 38 : 36}
        className="h-full overflow-hidden bg-bg-secondary">
        {children}
      </Panel>
      {left && handle}
    </>
  );
}
