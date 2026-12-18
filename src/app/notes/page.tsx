"use client";

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { VaultWorkspace } from "@/features/notes";

export default function GlobalNotesPage() {
  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <TopNav />
      <Suspense
        fallback={
          <div className="flex flex-1 min-h-0 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        }
      >
        <VaultWorkspace />
      </Suspense>
    </div>
  );
}
