"use client";

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { VaultWorkspace } from "@/features/notes";

export default function GlobalNotesPage() {
  return (
    <>
      <Suspense
        fallback={
          <div className="flex flex-1 min-h-0 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        }
      >
        <VaultWorkspace />
      </Suspense>
    </>
  );
}
