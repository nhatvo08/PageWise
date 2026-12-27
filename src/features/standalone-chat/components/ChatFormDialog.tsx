import type { FormEvent, ReactNode } from "react";

export function ChatFormDialog({ onClose, onSubmit, scrollable, children }: {
  onClose: () => void;
  onSubmit: (event: FormEvent) => Promise<void>;
  scrollable?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <form
        onSubmit={(e) => void onSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className={
          "w-full max-w-lg rounded-2xl border p-5 shadow-2xl space-y-4" +
          (scrollable ? " max-h-[90vh] overflow-y-auto pw-chat-scroll-subtle" : "")
        }
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        {children}
      </form>
    </div>
  );
}
